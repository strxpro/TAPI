import Constants from 'expo-constants';
import * as Notifications from 'expo-notifications';
import type { Events, Opened, Permission, PushToken, Reminder, ScheduleResult, Topic } from '../bridge/protocol';
import { isFromTalk } from '../bridge/rules';
import { can, copy, permission, PLATFORM } from './phone';

const TOPICS: readonly Topic[] = ['bookings', 'points', 'social'];
/** Since Android 8 the channel decides about the sound, not the message. The function `push` sends the silent ones here. */
const QUIET = 'social_quiet';

/** While the app is open the view shows the news itself, a system banner on top would double it. */
Notifications.setNotificationHandler({
  handleNotification: () =>
    Promise.resolve({ shouldShowBanner: false, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false }),
});

/** Android 13 shows no permission prompt until a channel exists. Names follow the app's language. */
export async function nameChannels(): Promise<void> {
  if (PLATFORM !== 'android') return;
  const { topics, quietTopic } = copy();
  for (const topic of TOPICS) {
    await Notifications.setNotificationChannelAsync(topic, {
      name: topics[topic],
      importance: topic === 'bookings' ? Notifications.AndroidImportance.HIGH : Notifications.AndroidImportance.DEFAULT,
    });
  }
  await Notifications.setNotificationChannelAsync(QUIET, {
    name: quietTopic,
    importance: Notifications.AndroidImportance.LOW,
    sound: null,
    enableVibrate: false,
  });
}

export const notifyPermission = async (): Promise<Permission> => permission(await Notifications.getPermissionsAsync());

export async function askToNotify(): Promise<Permission> {
  await nameChannels();
  return permission(await Notifications.requestPermissionsAsync());
}

let lastToken = '';

/** `device`: the address the system has just given us. Asking for it again would announce it again, in a loop. */
export async function pushToken(device?: Notifications.DevicePushToken): Promise<PushToken> {
  if (can.push !== 'yes') return { token: null, reason: can.push };
  if ((await notifyPermission()) !== 'granted') return { token: null, reason: 'permission' };
  // Asked at every start: whoever agreed before a channel was added gets it here.
  await nameChannels();
  const extra = Constants.expoConfig?.extra as { eas?: { projectId?: string } } | undefined;
  const projectId = extra?.eas?.projectId;
  if (!projectId) return { token: null, reason: 'not_configured', detail: 'extra.eas.projectId' };
  try {
    const { data } = await Notifications.getExpoPushTokenAsync({ projectId, devicePushToken: device });
    lastToken = data;
    return { token: data, platform: PLATFORM };
  } catch (error) {
    const code = error instanceof Error && 'code' in error ? error.code : null;
    return {
      token: null,
      reason: code === 'ERR_NOTIFICATIONS_NETWORK_ERROR' ? 'offline' : 'not_configured',
      detail: error instanceof Error ? error.message : String(error),
    };
  }
}

export async function schedule({ id, title, body, at, topic, link }: Reminder): Promise<ScheduleResult> {
  const date = new Date(at);
  if (!(date.getTime() > Date.now())) return { status: 'past' };
  const allowed = await notifyPermission();
  if (allowed !== 'granted') return { status: 'denied', permission: allowed };
  await nameChannels();
  await Notifications.scheduleNotificationAsync({
    identifier: id,
    content: { title, body, sound: true, data: { link: link ?? null } },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date, channelId: topic },
  });
  return { status: 'scheduled' };
}

export async function cancel(ids?: string[]): Promise<void> {
  if (!ids) return Notifications.cancelAllScheduledNotificationsAsync();
  await Promise.all(ids.map((id) => Notifications.cancelScheduledNotificationAsync(id)));
}

export const setBadge = (count: number): Promise<boolean> => Notifications.setBadgeCountAsync(count);

const linkOf = ({ request }: Notifications.Notification): unknown => request.content.data?.link ?? null;

/** Everything on the lock screen, or only what one conversation has left there. */
export async function clearDelivered(talkId?: string): Promise<void> {
  if (talkId === undefined) return Notifications.dismissAllNotificationsAsync();
  const shown = await Notifications.getPresentedNotificationsAsync();
  await Promise.all(shown.filter((one) => isFromTalk(linkOf(one), talkId)).map(({ request }) => Notifications.dismissNotificationAsync(request.identifier)));
}

/** The system reports a tap that started the app twice: as "the last response" and as an event. */
let handled = '';
function opened({ notification }: Notifications.NotificationResponse): Opened | null {
  const key = `${notification.request.identifier}@${notification.date}`;
  if (key === handled) return null;
  handled = key;
  return { from: 'notification', link: linkOf(notification) };
}

/** The notification that started the app, if one did. */
export function firstOpened(): Opened | null {
  const response = Notifications.getLastNotificationResponse();
  if (!response) return null;
  Notifications.clearLastNotificationResponse();
  return opened(response);
}

type Emit = <E extends 'opened' | 'notification' | 'pushToken'>(name: E, payload: Events[E]) => void;

export function watchNotifications(emit: Emit): () => void {
  const listeners = [
    Notifications.addNotificationResponseReceivedListener((response) => {
      const event = opened(response);
      // Otherwise the next start of the app in this process would take it for the tap that opened it.
      Notifications.clearLastNotificationResponse();
      if (event) emit('opened', event);
    }),
    Notifications.addNotificationReceivedListener((notification) => {
      const { title, body } = notification.request.content;
      emit('notification', { title: title ?? '', body: body ?? '', link: linkOf(notification) });
    }),
  ];
  if (can.push === 'yes') {
    listeners.push(
      Notifications.addPushTokenListener((device) => {
        const before = lastToken;
        void pushToken(device).then(({ token }) => {
          if (token !== null && before && token !== before) emit('pushToken', { token });
        });
      }),
    );
  }
  return () => listeners.forEach((listener) => listener.remove());
}
