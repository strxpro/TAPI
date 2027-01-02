import { BOOKING, CAPSULE, COUPON, GROUP, LIMITS, MOMENT, POINTS, QUEUE_DUE_HOURS, ROOM, TAP } from '../config/business';
import type { Content, Filled } from './types';

export const termsEn = (o: Filled): Content => ({
  title: 'Terms for guests',
  short: [
    `TAPI is free for you. You can have an account from the age of ${LIMITS.minAge} and delete it at any time.`,
    'You get points for visiting a venue, never for a review. They do not expire, but they cannot be turned into money.',
    `A coupon works for ${COUPON.minutes} minutes. The venue hands you the reward and is responsible for it.`,
    'Only someone who has tapped the stand in a venue can review it. We publish good and bad reviews.',
    'If we remove your content or block your account, we tell you why. You can appeal.',
  ],
  sections: [
    {
      id: 'kto',
      title: 'Who runs TAPI',
      body: [
        `TAPI is run by ${o.name}, ${o.address}, Poland, tax number (NIP) ${o.nip}, registered in: ${o.register}. In these terms, “we” means this company.`,
        `Write to us: ${o.email}. Call us: ${o.phone}.`,
        `For anything about content on TAPI (reports, appeals, questions from authorities) write to ${o.reportsEmail}, in Polish or English. This is our point of contact under the Digital Services Act (Regulation (EU) 2022/2065).`,
      ],
    },
    {
      id: 'uslugi',
      title: 'What TAPI does',
      body: [
        'TAPI is a city guide on your phone. With it you can:',
        [
          'browse venues, their menus, opening hours, offers, stories and events, in a list and on a map,',
          'tap the stand in a venue with your phone, or scan its code, and get points,',
          'swap points for coupons from venues,',
          'book a table at venues that take bookings on TAPI,',
          'plan a day out and save places,',
          'add friends, chat with them in pairs and in groups, and plan a night out together with a vote and photos,',
          'show stories to your friends, close time capsules and look for open groups in your town,',
          'write reviews and report content.',
        ],
        'You can look around without an account. You need one for points, coupons, bookings, saved places, friends and reviews.',
        'TAPI is free for guests. You only pay your phone company for data.',
        'Demo mode is there so you can look around the app. Its data are samples, and demo points and coupons cannot be used in a venue.',
      ],
    },
    {
      id: 'wymagania',
      title: 'What you need',
      body: [
        [
          'a phone with iOS or Android, in a version listed on TAPI’s page in the app store,',
          'an internet connection,',
          'for an account: a working e-mail address,',
          'for QR codes: a camera. For tapping: a phone with NFC. Without them you can type the code in.',
        ],
        'We ask for access to your camera, location and notifications only when something needs it. You can say no and still use the rest of TAPI.',
        'As with any online service, someone may try to trick you or get into your phone. Keep your system up to date and never give anyone your sign-in code. We never ask for it.',
      ],
    },
    {
      id: 'konto',
      title: 'Your account',
      body: [
        `You can open an account if you are ${LIMITS.minAge} or older. Under 18? Show these terms to a parent or guardian, because you may need their consent to enter into a contract.`,
        'You give your e-mail, type in the six digits we send, confirm your age and accept the terms. At that moment we have a contract for using TAPI, with no end date.',
        'An account is for one person. Do not open several accounts to collect more points, and do not hand yours to someone else.',
        'You can read these terms before you open an account and at any time later in the app. You can copy them or send them to yourself.',
      ],
    },
    {
      id: 'punkty',
      title: 'Points',
      body: [
        `A tap in a venue gives you ${POINTS.visit} points. Your first visit there gives another ${POINTS.firstVisit}. If you go out week after week, the first tap of a week adds a streak: ${2 * POINTS.streakPerWeek} points in the second week in a row, ${3 * POINTS.streakPerWeek} in the third and so on, up to ${POINTS.streakMax}.`,
        [
          `In one venue you can collect points once every ${TAP.againAfterHours} hours.`,
          `Within ${TAP.againAfterHours} hours you can collect points in at most ${TAP.maxPerDay} venues.`,
          'You have to be there, during opening hours. If you share your location, we check how far you are from the venue.',
          'Staff do not collect points in their own venue.',
          'There are no points for reviews. Not on TAPI and not on Google.',
        ],
        'Points do not expire. They are not money: we do not exchange them for cash, and you cannot buy, sell or give them away. They disappear together with your account.',
        'We can take back points collected against these rules, for example with a photo of the code, with a bot or from several accounts. We will tell you how many and why. We also correct mistakes that went against you.',
        'If we decide to end or change the points, we will tell you at least 30 days ahead, so that you can use what you have.',
      ],
    },
    {
      id: 'kupony',
      title: 'Coupons and rewards',
      body: [
        'Offers are made by venues. Each one says what you get, how many points it costs, until when and on what conditions.',
        [
          `A coupon is valid for ${COUPON.minutes} minutes after you claim it. Claim it at the bar, not at home.`,
          `You can have one active coupon at a time and claim ${COUPON.perDay} within a day.`,
          'You show the coupon to the staff. It counts once they confirm it, and only once.',
          'If a coupon runs out or you give it back, the points return by themselves.',
          `An offer for 0 points needs a tap in that venue within the last ${TAP.againAfterHours} hours.`,
        ],
        'The venue hands you the reward. It is responsible for its quality, safety, ingredients and for matching the description. We are responsible for points and coupons working the way we describe here.',
        'Did a venue refuse a valid coupon? Report it in the app. We will return the points and take it up with the venue.',
        'Alcohol cannot be a reward or part of an offer on TAPI. If you see one, please report it.',
        'When a particular product is reduced, we show three prices: the current one, the regular one and the lowest one in the 30 days before the reduction. The venue provides them.',
      ],
    },
    {
      id: 'lokale',
      title: 'Venues are separate businesses',
      body: [
        'Food, services, tickets and your table come from the venue or the organiser. Your contract is with them, not with us, and complaints about what you buy go to them. Venues run on TAPI by their owner have declared to us that they act as traders. So you have consumer rights towards them.',
        'Prices, menus, allergens, opening hours and photos are entered by the venue. We check that the venue exists and who runs it, but not every item on the menu.',
        'Do you have an allergy? Always ask the staff before you order. If TAPI says nothing about allergens, it does not mean a dish has none.',
        'If you spot a mistake, report it from the venue’s page.',
      ],
    },
    {
      id: 'rezerwacje',
      title: 'Bookings',
      body: [
        'You book with the venue, and we pass on your request: the date, the time, the number of people, your name, and your phone number and note if you add them. We charge neither you nor the venue for a booking.',
        [
          'A booking counts when its status is “confirmed”. Some venues confirm small groups at once.',
          `No answer within ${BOOKING.answerHours} hours, or by the time of the booking at the latest, means the request has run out.`,
          `You can have at most ${BOOKING.perGuest} upcoming bookings at a time.`,
          'Not coming? Cancel in the app, by the time of the booking at the latest.',
        ],
        'The venue can cancel a booking too. You will get a message, with the reason if they give one.',
      ],
    },
    {
      id: 'plan',
      title: 'The map and day plans',
      body: [
        'Day plans, distances, walking times and costs are suggestions. Hours and prices can change, so check with the venue before you go.',
        'On the way, watch the street, not your phone.',
        ...(o.showsGoogle ? ['The “Ratings and photos on Google” card shows content from Google Maps: Google draws it, and we neither keep anything from it nor mix it with reviews in TAPI. When you use it, you are bound by the Google Maps terms (maps.google.com/help/terms_maps) and the Google privacy policy applies (policies.google.com/privacy).'] : []),
      ],
    },
    {
      id: 'kolejnosc',
      title: 'How we decide the order',
      body: [
        'In the list of suggested venues these things count, the most important first: whether the venue is open now, whether it matches your interests, and how near it is if you share your location.',
        'A venue on the VIP plan can pay to be highlighted. Such a place always carries the word “Reklama” (advertisement), in the list and on the map, and there is at most one on each page of the list. Apart from that, payment does not change the order.',
        'You can also sort the list by distance, by rating or newest first. Then only that counts.',
        'Offers start with the ones you have enough points for. Stories start with the ones you have not seen.',
        'In a day plan, the mood you pick weighs the most. Then come events and your interests, then an offer, and guests’ ratings last. Distance takes points away. Places that are closed or too expensive are left out. Nobody can pay for a place in a plan.',
      ],
    },
    {
      id: 'opinie',
      title: 'Reviews and how we check them',
      body: [
        'Only a person whose account has tapped the stand or scanned the code of a venue can review it. Next to the review we show the day of that visit.',
        'A tap tells us that the phone had the code from the venue. We do not check whether the author bought anything, and we do not claim that they did.',
        [
          'One person has one review per venue. They can change or remove it.',
          'A venue’s team cannot review their own venue.',
          'We publish all reviews, good and bad. We remove only those that break these terms or the law.',
          'The average is counted from all reviews visible on TAPI, and each one weighs the same.',
          'Nobody gets points, money or a discount for a review. A venue cannot pay for one, nor have one removed because it is bad.',
        ],
        'The venue can reply to a review. The reply is shown below it.',
      ],
    },
    {
      id: 'tresci',
      title: 'What you may post',
      body: [
        'Your reviews, messages and photos stay yours. You only allow us to store them and show them on TAPI to the people they are meant for, free of charge and for as long as they are in the app.',
        'Post only what you have the right to post. Before you add a photo of somebody else, ask them. You must not post content that:',
        [
          'breaks the law, threatens, harasses or stirs up hatred,',
          'shows sex or violence, and above all anything that harms children,',
          'reveals other people’s data or image without their consent,',
          'pretends to be someone else, is made up, bought or part of a scam,',
          'is spam or advertising,',
          'encourages drinking alcohol,',
          'infringes copyright.',
        ],
        'You must not harm TAPI either: do not get around its security, collect data with a bot or fake visits.',
        `A night out has room for ${ROOM.members} people. Photos unlock the next day at ${ROOM.revealAt}, and the whole room is deleted ${ROOM.keepDays} days later.`,
        `A story for friends disappears after ${MOMENT.hours} hours. A time capsule opens only on the chosen day or when you come back to its venue, after ${CAPSULE.years} years at the latest. We will not open it earlier on request, so do not put your only copy of an important photo in it.`,
        `You can open a group once your account is ${GROUP.accountDays} days old. Whoever runs it decides who comes in. A group that breaks these rules is taken off the list.`,
      ],
    },
    {
      id: 'zgloszenia',
      title: 'Reports and decisions',
      body: [
        `Anyone can report a venue, an offer, an event, a story, a review, a message, a photo, a group or a person: with the “Report” button or at ${o.reportsEmail}. Without an account, leave your e-mail so that we can answer. Tell us what is wrong and where to find it.`,
        `A human reads every report. We aim to decide within ${QUEUE_DUE_HOURS.report} hours; harder cases can take longer. We tell the person who reported and the author of the content what we decided.`,
        'Software checks only one thing here: words about alcohol in offers, stories and events. Such a text is not published until its author changes it.',
        'Depending on how serious it is, we can keep the content, remove it, take back points, suspend a venue or block an account. We consider the content, its effects, the intent and whether it keeps happening.',
        'When we remove your content or block your account, you get the reasons: what happened, which rule or law it breaks, whether it started with a report and how to appeal. With a blocked account you can still read the reason, download your data and delete the account.',
        'If someone often sends unfounded reports, we may stop handling them for a while. We warn them first.',
        'If a report points to a danger to someone’s life or safety, we inform the police.',
      ],
    },
    {
      id: 'odwolanie',
      title: 'Appeals',
      body: [
        `Do you disagree with a decision, including a decision to keep something you reported? Write to ${o.reportsEmail} within 6 months. Just say which case it is and why you see it differently. It costs nothing.`,
        'We answer within 14 days. If we were wrong, we restore the content, the account or the points.',
        'You can also complain to the President of the Office of Electronic Communications (Prezes UKE), who oversees the Digital Services Act in Poland, or go to court. You do not have to appeal to us first.',
      ],
    },
    {
      id: 'reklamacje',
      title: 'Complaints',
      body: [
        `Something on TAPI does not work, or your points do not add up? Write to ${o.email}: what happened, when, and what you expect. Give the e-mail of your account.`,
        'We answer by e-mail within 14 days. If we do not, your complaint counts as accepted.',
        'Under the Polish Consumer Rights Act you have the right to a service that matches the contract. If it does not, you can ask us to put it right, and if we do not, withdraw from the contract.',
        'If we cannot agree, a municipal or district consumer ombudsman in Poland can help you free of charge. You can also ask the Trade Inspection (Inspekcja Handlowa) for mediation. It is voluntary for both sides. If you live in another EU country, the European Consumer Centre there can help.',
      ],
    },
    {
      id: 'koniec',
      title: 'Ending the contract',
      body: [
        'You can delete your account at any time and without giving a reason, in the “Profile” tab. That ends the contract.',
        `You choose when: at once or in ${LIMITS.deletionDays} days. “At once” cannot be undone. If you choose ${LIMITS.deletionDays} days, the account sleeps until then: friends do not see you, notifications go quiet and your bookings are cancelled. During that time you can sign in and keep it, or delete it straight away. After that it is gone for good.`,
        `One exception: if you are the only person running a venue on TAPI, we close the venue’s matters first, in ${LIMITS.deletionDays} days at the most.`,
        `As a consumer you can also withdraw from the contract within 14 days of opening the account. Just delete the account or write to ${o.email}. The result is the same and it costs nothing.`,
        'We can end the contract for a serious reason, for example if we close TAPI or if someone keeps seriously breaking these terms after a warning. We tell you at least 30 days ahead. We block without notice only when somebody needs protection or the law requires it.',
      ],
    },
    {
      id: 'odpowiedzialnosc',
      title: 'What we are responsible for',
      body: [
        'We are responsible for TAPI working the way we describe it. Breaks and bugs happen. We fix them, and we give back points lost through our mistake.',
        'We are not responsible for what venues, organisers and other guests do. We do help to sort things out, and we remove illegal content once we know about it.',
        'Nothing in these terms takes away the rights you have as a consumer.',
      ],
    },
    {
      id: 'zmiany',
      title: 'Changes to these terms',
      body: [
        'We can change the terms for a good reason: when the law changes, when a feature is added or removed, or when security needs it.',
        'We will tell you in the app at least 15 days ahead and ask you to accept the new terms on the day they start. If you do not want them, delete your account. Until that day the old terms apply.',
      ],
    },
    {
      id: 'inne',
      title: 'Finally',
      body: [
        'How we use your data is described in a separate privacy policy.',
        'The contract is made in Polish and under Polish law. If you live in another EU country, you keep the protection your own law gives you.',
        'The English and Italian versions are translations. If they differ from the Polish one, the version that is better for the consumer applies.',
        'You download the app from Apple’s or Google’s store. The store has its own rules, but we are responsible for TAPI, not the store.',
      ],
    },
  ],
});
