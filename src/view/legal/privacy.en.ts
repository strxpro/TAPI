import { BOOKING, CAPSULE, CROWD, GROUP, LIMITS, MOMENT, ROOM, TALK, USAGE } from '../config/business';
import type { Content, Filled } from './types';

export const privacyEn = (o: Filled): Content => ({
  title: 'Privacy policy',
  short: [
    'We collect only what TAPI needs to work. We do not sell data, and we use no third-party tracking or advertising tools.',
    'Your phone’s location is used to work out distances and is not stored. We do store every tap, with the venue and the time, because points come from taps.',
    `Only the people in a chat can see it. We delete messages after ${TALK.keepDays} days, and a spot you send to friends as “I’m here” after ${TALK.hereKeepHours} hours.`,
    'A venue sees numbers, not people. It learns your first name only from a coupon, a booking or a review.',
    'Friends do not see your visits unless you switch that on.',
    'We send offers to your phone only if you agree. You can take that back with one tap.',
    'You can download your data and delete your account in the app.',
  ],
  sections: [
    {
      id: 'administrator',
      title: 'Who is responsible for your data',
      body: [
        `The controller of your data is ${o.name}, ${o.address}, Poland, tax number (NIP) ${o.nip}.`,
        `For anything about your data, write to ${o.email} or to the company’s address.`,
      ],
    },
    {
      id: 'dane',
      title: 'What data, what for and for how long',
      body: [
        'You can look around TAPI without an account. Then we do not know who you are. If you have an account, we store:',
        {
          head: ['Data', 'What for', 'Legal basis (GDPR)', 'How long'],
          ids: ['account', 'visits', 'coupons', 'saved', 'bookings', 'friends', 'talks', 'here', 'moments', 'capsules', 'groups', 'evenings', 'reviews', 'notifications', 'offers', 'cases', 'security', 'letters'],
          rows: [
            [
              'Account: e-mail, name, year of birth or a confirmation of age, language, interests, privacy settings, the day you joined and the day you were last here, the version of the terms you accepted. A surname, a photo or a drawn face, nickname, phone number, town, birthday, a few words about yourself, how you found us and who you go out with most, if you give them. No other guest and no venue sees the surname. Cities and languages you ask us for',
              'To sign you in, call you by your name and show TAPI your way',
              'Contract (Art. 6(1)(b))',
              'Until you delete the account',
            ],
            [
              'Visits: the venue and the time of each tap, points earned, your streak, uncovered parts of the map',
              'Points, level, the map under the fog, the right to write a review',
              'Contract (b)',
              'Until you delete the account. After that only the number of visits stays with the venue, without you',
            ],
            [
              'Points and coupons: points history, daily rewards, claimed and used coupons',
              'Keeping points and rewards right, spotting abuse',
              'Contract (b), our legitimate interest in fair play (f)',
              'Until you delete the account',
            ],
            [
              'Saved venues and events, your collections of venues, day plans, stories you have seen',
              'So that you can come back to them and stories start with new ones. A saved plan does not include the place you start from',
              'Contract (b)',
              'Until you remove them or delete the account',
            ],
            [
              'Bookings: venue, date, time, number of people, name, and phone number and note if you add them',
              'Passing the booking to the venue, a reminder, status changes',
              'Contract (b)',
              `Phone number and note: ${BOOKING.keepContactDays} days after the booking. The rest until you delete the account, then in the venue’s statistics without you`,
            ],
            [
              'Friends: your friends and the people you blocked, requests, invitations, groups',
              'So that only friends and people from your groups can write to you, and blocking works',
              'Contract (b)',
              'Until you remove them or delete the account',
            ],
            [
              `Chats in pairs and groups: messages, photos, voice messages of up to ${TALK.voiceSeconds} seconds, reactions, votes in polls and what you have already read`,
              'So that a message arrives and you can come back to it',
              'Contract (b)',
              `${TALK.keepDays} days from sending. Sooner if you delete the message or your account`,
            ],
            [
              '“I’m here”: a spot you point to on the map, or a venue where you tapped',
              'So that friends in the chat know where to find you. Only when you send it',
              'Contract (b)',
              `The spot: ${TALK.hereKeepHours} hours. The message itself and the name of the venue: like the rest of the chat`,
            ],
            [
              'Stories for friends: a photo or a few words, the venue if you name one, who has seen them and how they answered, whom you hide them from',
              'So that your friends see what you are up to, and the people you choose do not',
              'Contract (b)',
              `${MOMENT.hours} hours, together with the list of who has seen it. A reported one: until the decision. The list of people you hide them from: until you change it or delete the account`,
            ],
            [
              'Time capsule: photos, voice messages and words you put in, who is in it, the venue and the opening day',
              'So that it can be opened on the chosen day or after coming back to the venue',
              'Contract (b)',
              'Until you leave the capsule or delete the account. After the opening you can also remove a single thing',
            ],
            [
              'Open groups: the topic, description and town of a group you show to others, and your requests to join',
              'So that someone in the town can find the group and ask to join',
              'Contract (b)',
              `The description: as long as the group is open, also after you leave it. A request: until it is accepted, ${GROUP.askDays} days at most`,
            ],
            [
              'Nights out: who is coming, messages, votes, photos',
              'Making plans and sharing the photos the next day',
              'Contract (b)',
              `All of it: ${ROOM.keepDays} days after the photos unlock`,
            ],
            [
              'Reviews: stars, text, the day of the visit, your first name',
              'So that others know what to expect',
              'Contract (b)',
              'Until you remove the review or delete the account',
            ],
            [
              'Notifications: the inbox in the app and what you have read there, the topics you chose, your phone’s address for notifications (token)',
              'News about bookings, points and friends',
              'Contract (b). You allow showing them in your phone',
              'The token until you turn notifications off or sign out. The inbox until you delete the account',
            ],
            [
              'Consent to offers: whether you gave it and when it changed',
              'Sending offers matched to your language, interests and the places you visited',
              'Your consent (a). Proof of consent: legitimate interest (f)',
              'We send until you take the consent back. The record of it stays until you delete the account',
            ],
            [
              'Reports, appeals and decisions with reasons, also the e-mail of a person without an account, and the log of what TAPI’s administrator did',
              'Removing illegal content, answering, defending against claims',
              'Duties under the Digital Services Act (c), legitimate interest (f)',
              `For ${o.keepCases}`,
            ],
            [
              'Security: the devices you are signed in on (kind, day of signing in, last use), wrong codes typed in, limits reached, the server’s log with the address of the connection and the time',
              'Protection against fraud, finding errors',
              'Legitimate interest in security (f)',
              `The list of devices: until you sign out. The server’s log: for ${o.keepLogs}`,
            ],
            ['Letters and e-mails to us', 'Answering, complaints', 'Contract (b), legal duty (c)', `For ${o.keepCases}`],
          ],
        },
        'Your name, e-mail and age are needed to open an account. Everything else is up to you. Only you see the year of birth and the phone number in your profile; a venue gets the number only with a booking.',
        'Do not write about your health in a booking note unless you have to. It is best to tell the staff about an allergy.',
        `You can delete your account at once or in ${LIMITS.deletionDays} days, to have time to change your mind. Once it is deleted, the data disappear from the app at once and from backups within ${o.keepBackups}. Only reports and invoices stay, for as long as the tables say. A chat between two people then disappears for the other person too, and your messages disappear from groups. A photo you send but never use is deleted after a day.`,
      ],
    },
    {
      id: 'lokal-dane',
      title: 'If you run a venue or work in one',
      body: [
        {
          head: ['Data', 'What for', 'Legal basis (GDPR)', 'How long'],
          ids: ['venue', 'proof', 'invoice'],
          rows: [
            [
              'Your role in the venue and the day you joined, notification settings for the venue, a record of changes in the venue',
              'To know who may do what and who changed what',
              'Contract (b), legitimate interest (f)',
              `Until you leave the team or delete the account. The record of changes: for ${o.keepCases}`,
            ],
            [
              'The contact number, message and document sent to show that the venue is yours',
              'Checking that the right person runs the venue',
              'Contract (b), legitimate interest (f)',
              `For ${o.keepVenueProof} after the decision`,
            ],
            [
              'Invoice details, the address and phone number for sending a stand, orders and the plan',
              'Invoice, delivery, settlement',
              'Contract (b), tax law (c)',
              'Invoices: 5 years from the end of the year in which the tax was due',
            ],
          ],
        },
        'What stands on a venue’s page (name, address, phone, photos) is public. A venue that nobody runs on TAPI yet is added by us, from what can be seen on the spot or what the venue has published itself. If it is yours, you can take it over, correct it or ask us to remove it.',
        'A booking taken by phone is entered into TAPI by the venue. The venue is responsible for those data, and we store them on its behalf.',
      ],
    },
    {
      id: 'lokalizacja',
      title: 'Location',
      body: [
        'We ask for your location only when you want to see what is near or tap in a venue. You decide in your phone’s own window. TAPI works without it too, it just shows no distances.',
        'If you agree, your phone sends its location together with the question, the server works out the distance and forgets the location at once. We do not store it and do not pass it to venues or friends.',
        `There is one exception, and it is up to you: “I’m here” in a chat. It is a single message with a spot you point to on the map, not tracking. We delete the spot after ${TALK.hereKeepHours} hours.`,
        'We do not check your location in the background when the app is closed.',
        'Visits can show where you spend your time. That is why friends do not see them unless you switch it on, and then only the last venue and the day, without the hour. A venue never learns who tapped. In the administrator’s panel, a person’s points history does not show venues.',
        'The basis is your consent (Art. 6(1)(a) GDPR). You can take it back in your phone’s settings.',
      ],
    },
    {
      id: 'rozmowy',
      title: 'Chats with friends',
      body: [
        [
          'Who can see a chat: only the people in it. Someone who joins a group does not see what came before. On a night out they see everything.',
          'Voice messages: the microphone is on only while you record. The recording leaves your phone only when you send it.',
          'Photos and voice messages have no public address. Only someone who can see the message can open them.',
          'A deleted message: its content disappears for everyone at once. Nobody can open the photo or recording any more, and we erase it from the server by the second night at the latest.',
          'Blocking: a chat between the two of you disappears for both, with its photos and voice messages. We do not tell the other person why. If you unblock them, you can read it again. In a group you no longer see what they write, but they still see you.',
          'Others can see that you are typing or recording, and what you have read. You can switch the second one off in the chat’s settings, but then you will not see who has read yours.',
          'A notification shows the beginning of a message on your lock screen. You can turn previews off in your phone’s settings.',
        ],
        'TAPI’s panel has no view of chats. When someone reports a message, the administrator sees that one message and decides whether to remove it.',
        'Chats are encrypted on the way between your phone and the server, but not in a way that only your phones could read them. Do not send passwords or card numbers in them.',
      ],
    },
    {
      id: 'spolecznosc',
      title: 'Stories, capsules and groups',
      body: [
        [
          `A friend’s story is seen only by that person’s friends, for ${MOMENT.hours} hours. You can hide yours from anyone you choose, and we will not tell them. If you name a venue, your friends also see the story on that venue’s page.`,
          'The author of a story sees who has opened it. An answer is a message in your chat: when the story is gone, only the words stay.',
          'Time capsule: before the opening the server gives its content to nobody, not even to you, and TAPI’s panel does not show it. The people in it see only who has added something.',
          'Before the opening, the data you download say only what kind of thing you put in and when. You can take your things out until the capsule is closed. After that you can leave it and take everything of yours with you.',
          'Open group: anyone with an account sees its name, description, town and number of people. Only the people inside see who is in it and what you write.',
          'When you ask to join a group, whoever runs it sees your first name, photo, nickname and what you write. We will not tell you about a refusal.',
          `On the map and on your page friends see where you are only when you send “I’m here” from a venue, and for ${TALK.hereShownHours} hours at most. A spot in the street is never shown there.`,
        ],
        'When someone reports a story, a thing from an opened capsule or a group, the administrator sees only that and decides whether to remove it.',
        'We protect stories and capsules the same way as chats: they are encrypted on the way, but not in a way that only your phones could read them.',
      ],
    },
    {
      id: 'telefon',
      title: 'What stays on your phone',
      body: [
        [
          'the sign-in key, in your phone’s secure storage,',
          'language, look, sounds and vibrations,',
          'stories seen without an account,',
          'text you have started and messages waiting for a connection, until they are sent or you sign out,',
          'a copy of screens you opened lately, and reminders you set.',
        ],
        'The app needs these to work, so we do not ask about them separately. We use no files or identifiers for advertising.',
        'The camera picture is used to read a code and stays on your phone. We send only photos that you add, without the place and date stored in them. Your phone does not store what others write to you.',
      ],
    },
    {
      id: 'liczniki',
      title: 'Counters that help us improve TAPI',
      body: [
        'We count which parts of TAPI are used. We store the day, the town, the name of the screen, the action and how many times, for example: “Skoczów, map, opened 3 times”.',
        `These numbers hold no account, phone number, hour or venue, so they cannot tell anyone who did what. We delete them after ${USAGE.keepDays} days. You can turn them off in Settings: “Help improve TAPI”.`,
        `Age, what you like, who you go out with, where you live and how you found us are seen only as numbers for everybody together. A group smaller than ${CROWD.min} people is not shown, not even to us.`,
      ],
    },
    {
      id: 'odbiorcy',
      title: 'Who else sees your data',
      body: [
        [
          'The venue: with a booking, what you put in it; with a coupon, your first name. What the venue later does with the booking data is its own responsibility.',
          'Everybody: your review with your first name and the day of the visit. A day plan with your first name is visible to anyone you send the link to.',
          'Anyone who knows your nickname and types it in full: your name and photo, so they can ask to be friends. You can turn this off in the privacy settings.',
          'Friends: your name, nickname, photo, level, points in the ranking (you can leave it), how many different places you have been to without their names (you can switch it off in the privacy settings) and the groups you share. What you send in a chat is visible to everyone in it.',
          'TAPI’s administrator: in the panel your name and e-mail are masked. They are uncovered only when needed, and every time is logged with the reason.',
          'Courts, the police and authorities: when the law requires it. Invoices for venues go to the Polish national e-invoice system.',
        ],
        'These companies help us run TAPI:',
        {
          head: ['Company', 'What it does', 'What data', 'Where'],
          rows: [
            ['Supabase', 'Database, sign-in, files', 'Everything described above', o.databaseRegion],
            [o.emailProvider, 'Sends the e-mail with the sign-in code', 'E-mail address, the message', 'As agreed with the provider'],
            ['Expo (650 Industries, Inc.)', 'Passes notifications on', 'Your phone’s token, the notification, including the beginning of a friend’s message', 'USA'],
            ['Apple and Google', 'Deliver notifications to your phone', 'Your phone’s token, the notification, including the beginning of a friend’s message', 'USA and other countries'],
            [o.mapProvider, 'Sends the drawing of the map', 'The address of your connection, the part of the map you look at', 'As agreed with the provider'],
            ...(o.scansMenus ? [[o.menuScanProvider, 'Reads a menu from a photo when a venue asks for it', 'A photo of the menu', 'As agreed with the provider']] : []),
          ],
        },
        ...(o.showsGoogle ? ['The “Ratings and photos on Google” card is drawn by Google with content from Google Maps. Only when you open it does your phone connect to Google, so Google sees the address of your connection and which venue it is about. We do not give it your name, your account or your location from TAPI. From there on, the Google privacy policy (policies.google.com/privacy) and the Google Maps terms (maps.google.com/help/terms_maps) apply.'] : []),
        'When you open a link to Google, Instagram, a venue’s website or tickets, you leave TAPI. From there on, that site’s rules apply.',
      ],
    },
    {
      id: 'poza-eog',
      title: 'Data outside Europe',
      body: [
        'Some of these companies work in the USA. We pass data to them on the basis of the European Commission’s standard contractual clauses, or of its decision on adequate protection in the USA if the company is on the Data Privacy Framework list.',
        `For a copy of the safeguards, write to ${o.email}.`,
      ],
    },
    {
      id: 'dopasowanie',
      title: 'Personalisation and advertising',
      body: [
        'The interests you pick set the order of venues and help to put together a day plan. You can change or clear them in the “Profile” tab.',
        'Only with your consent do we choose offers for your phone: by language, interests, venues you have visited and how long ago your last tap was. Without it we do not even count you in the audience. We decide what is sent; venues never get a list of people.',
        `We send offers at most ${LIMITS.broadcastsPerWeek} times a week and never between ${LIMITS.quietFrom} and ${LIMITS.quietTo}.`,
        'No software here takes decisions that would have legal effects for you. Blocking an account is always decided by a human.',
      ],
    },
    {
      id: 'prawa',
      title: 'Your rights',
      body: [
        [
          'See and download your data: in the “Profile” tab, at once, as a file.',
          'Correct them: in your profile.',
          'Delete them: with your account in the “Profile” tab, or one by one, for example a review or a message.',
          'Take back consent: at any time. It changes nothing about the past, and you lose nothing by it.',
          'Object to the use of data based on legitimate interest, and to offers always and without a reason.',
          'Ask us to stop using your data for a while, apart from storing them.',
          'Move your data to another service.',
        ],
        `For rights that are not in the app, write to ${o.email}. We answer within a month at the latest. We may ask you to confirm that it is you.`,
        'You can also complain to the President of the Personal Data Protection Office (Prezes UODO), ul. Stanisława Moniuszki 1A, 00-014 Warsaw, Poland, uodo.gov.pl. If you live in another EU country, you can go to the authority there.',
      ],
    },
    {
      id: 'bezpieczenstwo',
      title: 'How we protect data',
      body: [
        [
          'You sign in with a code from an e-mail, so there is no password to steal.',
          'The connection is encrypted.',
          'With every question the database checks who is asking and what they may see.',
          'Photos and voice messages from chats, friends’ stories and capsules, and venues’ documents, have no public address.',
        ],
        'If there were a leak that could harm you, we would write to you and inform the authority.',
      ],
    },
    {
      id: 'wiek',
      title: 'Age',
      body: [
        `Accounts are for people aged ${LIMITS.minAge} and over. We ask you to confirm your age but do not check documents. If you know of an account of a younger child, write to ${o.email}. We will delete it.`,
      ],
    },
    {
      id: 'zmiany',
      title: 'Changes',
      body: [
        'If we change how we use data, we will tell you in the app before the change takes effect. If a new consent is needed, we will ask for it separately.',
      ],
    },
  ],
});
