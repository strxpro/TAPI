import { BOOKING, CAPSULE, COUPON, GROUP, LIMITS, MOMENT, POINTS, QUEUE_DUE_HOURS, ROOM, TAP } from '../config/business';
import type { Content, Filled } from './types';

export const termsIt = (o: Filled): Content => ({
  title: 'Condizioni per gli ospiti',
  short: [
    `TAPI per te è gratis. Puoi avere un account dai ${LIMITS.minAge} anni ed eliminarlo quando vuoi.`,
    'I punti arrivano quando visiti un locale, mai per una recensione. Non scadono, ma non si possono convertire in denaro.',
    `Un coupon vale ${COUPON.minutes} minuti. Il premio te lo dà il locale, che ne risponde.`,
    'Può recensire un locale solo chi ha toccato con il telefono il suo espositore. Pubblichiamo recensioni buone e cattive.',
    'Se rimuoviamo un tuo contenuto o blocchiamo l’account, ti spieghiamo perché. Puoi fare ricorso.',
  ],
  sections: [
    {
      id: 'kto',
      title: 'Chi gestisce TAPI',
      body: [
        `TAPI è gestita da ${o.name}, ${o.address}, Polonia, partita IVA (NIP) ${o.nip}, registro: ${o.register}. In queste condizioni “noi” significa questa azienda.`,
        `Scrivici: ${o.email}. Chiamaci: ${o.phone}.`,
        `Per tutto ciò che riguarda i contenuti su TAPI (segnalazioni, ricorsi, richieste delle autorità) scrivi a ${o.reportsEmail}, in polacco o in inglese. È il nostro punto di contatto ai sensi del regolamento sui servizi digitali (UE 2022/2065).`,
      ],
    },
    {
      id: 'uslugi',
      title: 'Che cosa offre TAPI',
      body: [
        'TAPI è una guida della città sul telefono. Con TAPI puoi:',
        [
          'guardare i locali, i menu, gli orari, le offerte, le storie e gli eventi, in elenco e sulla mappa,',
          'avvicinare il telefono all’espositore di un locale, o scansionare il suo codice, e ricevere punti,',
          'trasformare i punti in coupon dei locali,',
          'prenotare un tavolo nei locali che accettano prenotazioni su TAPI,',
          'organizzare la giornata e salvare i posti,',
          'aggiungere amici, scrivere in due o nel gruppo e preparare una serata insieme, con voto e foto,',
          'mostrare storie agli amici, chiudere capsule del tempo e cercare gruppi aperti nella tua località,',
          'scrivere recensioni e segnalare contenuti.',
        ],
        'Puoi guardare tutto senza account. Ti serve per punti, coupon, prenotazioni, posti salvati, amici e recensioni.',
        'Per gli ospiti TAPI è gratis. Paghi solo la connessione al tuo operatore.',
        'La modalità demo serve per dare un’occhiata all’app. I dati sono esempi, e i punti e i coupon della demo non si possono usare nei locali.',
      ],
    },
    {
      id: 'wymagania',
      title: 'Che cosa ti serve',
      body: [
        [
          'un telefono con iOS o Android, nella versione indicata nella pagina di TAPI nello store,',
          'una connessione a internet,',
          'per l’account: un indirizzo e-mail funzionante,',
          'per i codici QR: la fotocamera. Per il tocco: un telefono con NFC. Senza, puoi digitare il codice.',
        ],
        'Chiediamo l’accesso a fotocamera, posizione e notifiche solo quando serve davvero. Puoi rifiutare e usare il resto di TAPI.',
        'Come in ogni servizio online, qualcuno può provare a ingannarti o a entrare nel tuo telefono. Tieni aggiornato il sistema e non dare a nessuno il codice di accesso. Noi non te lo chiediamo mai.',
      ],
    },
    {
      id: 'konto',
      title: 'L’account',
      body: [
        `Puoi creare un account se hai compiuto ${LIMITS.minAge} anni. Hai meno di 18 anni? Mostra queste condizioni a un genitore o tutore: per concludere un contratto potresti aver bisogno del suo consenso.`,
        'Indichi l’e-mail, scrivi le sei cifre che ti mandiamo, confermi l’età e accetti le condizioni. In quel momento nasce il contratto per l’uso di TAPI, a tempo indeterminato.',
        'L’account è di una sola persona. Non crearne altri per raccogliere più punti e non cedere il tuo.',
        'Puoi leggere queste condizioni prima di creare l’account e in ogni momento nell’app. Puoi copiarle o inviarle a te stesso.',
      ],
    },
    {
      id: 'punkty',
      title: 'Punti',
      body: [
        `Un tocco in un locale vale ${POINTS.visit} punti. La prima visita in quel locale ne vale altri ${POINTS.firstVisit}. Se esci una settimana dopo l’altra, il primo tocco della settimana aggiunge la serie: ${2 * POINTS.streakPerWeek} punti nella seconda settimana di fila, ${3 * POINTS.streakPerWeek} nella terza e così via, fino a ${POINTS.streakMax}.`,
        [
          `Nello stesso locale raccogli punti una volta ogni ${TAP.againAfterHours} ore.`,
          `In ${TAP.againAfterHours} ore puoi raccogliere punti in ${TAP.maxPerDay} locali al massimo.`,
          'Devi essere sul posto, negli orari di apertura. Se condividi la posizione, controlliamo la distanza dal locale.',
          'Il personale non raccoglie punti nel proprio locale.',
          'Le recensioni non danno punti. Né su TAPI né su Google.',
        ],
        'I punti non scadono. Non sono denaro: non li cambiamo in contanti e non puoi comprarli, venderli o cederli. Spariscono insieme all’account.',
        'Possiamo annullare i punti raccolti contro queste regole, per esempio con la foto di un codice, con un programma automatico o da più account. Ti diremo quanti e perché. Correggiamo anche gli errori a tuo sfavore.',
        'Se decidiamo di chiudere o cambiare la raccolta punti, ti avvisiamo almeno 30 giorni prima, così puoi usare quelli che hai.',
      ],
    },
    {
      id: 'kupony',
      title: 'Coupon e premi',
      body: [
        'Le offerte le crea il locale. Per ognuna vedi che cosa ricevi, quanti punti costa, fino a quando vale e a quali condizioni.',
        [
          `Un coupon vale ${COUPON.minutes} minuti da quando lo prendi. Prendilo al bancone, non a casa.`,
          `Puoi avere un solo coupon attivo e prenderne ${COUPON.perDay} in un giorno.`,
          'Mostri il coupon al personale. Vale quando il personale lo conferma, e una volta sola.',
          'Se il coupon scade o lo restituisci, i punti tornano da soli.',
          `Un’offerta da 0 punti richiede un tocco in quel locale nelle ultime ${TAP.againAfterHours} ore.`,
        ],
        'Il premio te lo dà il locale. È il locale a rispondere della qualità, della sicurezza, degli ingredienti e della corrispondenza alla descrizione. Noi rispondiamo del funzionamento di punti e coupon come descritto qui.',
        'Un locale ha rifiutato un coupon valido? Segnalacelo nell’app. Ti restituiamo i punti e chiariamo la cosa con il locale.',
        'Su TAPI gli alcolici non possono essere un premio né parte di un’offerta. Se ne vedi una, segnalala.',
        'Quando un prodotto è scontato mostriamo tre prezzi: quello attuale, quello normale e il più basso dei 30 giorni prima dello sconto. Li indica il locale.',
      ],
    },
    {
      id: 'lokale',
      title: 'I locali sono aziende separate',
      body: [
        'Cibo, servizi, biglietti e tavolo sono forniti dal locale o dall’organizzatore. Il contratto è con loro, non con noi, e a loro vanno i reclami su ciò che compri. I locali gestiti su TAPI dal titolare ci hanno dichiarato di agire come professionisti. Quindi verso di loro hai i diritti del consumatore.',
        'Prezzi, menu, allergeni, orari e foto li inserisce il locale. Verifichiamo che il locale esista e chi lo gestisce, ma non ogni voce del menu.',
        'Hai un’allergia? Chiedi sempre al personale prima di ordinare. Se su TAPI non ci sono informazioni sugli allergeni, non significa che il piatto non ne contenga.',
        'Se trovi un errore, segnalalo dalla scheda del locale.',
      ],
    },
    {
      id: 'rezerwacje',
      title: 'Prenotazioni',
      body: [
        'Prenoti presso il locale e noi gli passiamo la richiesta: data, ora, numero di persone, nome e, se li indichi, telefono e note. Per una prenotazione non facciamo pagare nulla né a te né al locale.',
        [
          'La prenotazione vale quando lo stato è “confermata”. Alcuni locali confermano subito i piccoli gruppi.',
          `Se il locale non risponde entro ${BOOKING.answerHours} ore, o al più tardi entro l’ora della prenotazione, la richiesta scade.`,
          `Puoi avere al massimo ${BOOKING.perGuest} prenotazioni future.`,
          'Non vieni? Annulla nell’app, al più tardi entro l’ora della prenotazione.',
        ],
        'Anche il locale può annullare. Ricevi un messaggio, con il motivo se il locale lo indica.',
      ],
    },
    {
      id: 'plan',
      title: 'Mappa e programma della giornata',
      body: [
        'Programmi, distanze, tempi a piedi e costi sono suggerimenti. Orari e prezzi possono cambiare: controlla con il locale prima di uscire.',
        'Per strada guarda dove vai, non il telefono.',
        ...(o.showsGoogle ? ['La scheda “Voti e foto su Google” mostra contenuti di Google Maps: la disegna Google e noi non ne salviamo nulla né la mescoliamo con le recensioni di TAPI. Quando la usi valgono per te i termini di Google Maps (maps.google.com/help/terms_maps) e le norme sulla privacy di Google (policies.google.com/privacy).'] : []),
      ],
    },
    {
      id: 'kolejnosc',
      title: 'Come nasce l’ordine',
      body: [
        'Nell’elenco dei locali consigliati contano, dal più importante: se il locale è aperto adesso, se corrisponde ai tuoi interessi e quanto è vicino, se condividi la posizione.',
        'Un locale con il piano VIP può pagare per essere in evidenza. Porta sempre la scritta “Reklama” (pubblicità), nell’elenco e sulla mappa, e in ogni pagina dell’elenco ce n’è al massimo uno. Per il resto, pagare non cambia l’ordine.',
        'Puoi anche ordinare l’elenco per distanza, per voto o dai più recenti. Allora conta solo quello.',
        'Le offerte iniziano da quelle per cui hai abbastanza punti. Le storie da quelle che non hai visto.',
        'Nel programma della giornata pesa di più l’atmosfera che scegli. Poi gli eventi e i tuoi interessi, poi un’offerta e infine il voto degli ospiti. La distanza toglie punti. I posti chiusi o troppo cari restano fuori. Nessuno può pagare per entrare nel programma.',
      ],
    },
    {
      id: 'opinie',
      title: 'Recensioni e come le controlliamo',
      body: [
        'Può recensire un locale solo chi, con il suo account, ha toccato l’espositore o scansionato il codice di quel locale. Accanto alla recensione mostriamo il giorno della visita.',
        'Il tocco dice che il telefono aveva il codice del locale. Non controlliamo se l’autore ha comprato qualcosa e non lo affermiamo.',
        [
          'Ogni persona ha una sola recensione per locale. Può cambiarla o toglierla.',
          'Il personale non recensisce il proprio locale.',
          'Pubblichiamo tutte le recensioni, buone e cattive. Togliamo solo quelle che violano queste condizioni o la legge.',
          'La media si calcola su tutte le recensioni visibili su TAPI e ognuna pesa allo stesso modo.',
          'Nessuno riceve punti, denaro o sconti per una recensione. Un locale non può pagarla né farla togliere perché è negativa.',
        ],
        'Il locale può rispondere. La risposta si vede sotto la recensione.',
      ],
    },
    {
      id: 'tresci',
      title: 'Che cosa puoi pubblicare',
      body: [
        'Le tue recensioni, i messaggi e le foto restano tuoi. Ci permetti solo di conservarli e di mostrarli su TAPI alle persone a cui sono destinati, gratis e finché sono nell’app.',
        'Pubblica solo ciò che hai il diritto di pubblicare. Prima di aggiungere la foto di un’altra persona, chiedile il permesso. Non puoi pubblicare contenuti che:',
        [
          'violano la legge, minacciano, perseguitano o incitano all’odio,',
          'mostrano sesso o violenza, e soprattutto fanno del male ai minori,',
          'rivelano dati o immagini di altri senza il loro consenso,',
          'fingono di essere qualcun altro, sono inventati, comprati o servono a una truffa,',
          'sono spam o pubblicità,',
          'invitano a bere alcolici,',
          'violano il diritto d’autore.',
        ],
        'Non puoi nemmeno danneggiare TAPI: non aggirare le protezioni, non raccogliere dati con programmi automatici e non fingere visite.',
        `Una serata insieme ha posto per ${ROOM.members} persone. Le foto si sbloccano il giorno dopo alle ${ROOM.revealAt} e l’intera stanza viene cancellata ${ROOM.keepDays} giorni più tardi.`,
        `Una storia per gli amici sparisce dopo ${MOMENT.hours} ore. Una capsula del tempo si apre solo il giorno scelto o quando torni nel suo locale, al più tardi dopo ${CAPSULE.years} anni. Non la apriamo prima su richiesta, quindi non metterci l’unica copia di una foto importante.`,
        `Puoi aprire un gruppo quando il tuo account ha ${GROUP.accountDays} giorni. Chi lo guida decide chi entra. Un gruppo che viola queste regole viene tolto dall’elenco.`,
      ],
    },
    {
      id: 'zgloszenia',
      title: 'Segnalazioni e decisioni',
      body: [
        `Chiunque può segnalare un locale, un’offerta, un evento, una storia, una recensione, un messaggio, una foto, un gruppo o una persona: con il pulsante “Segnala” o scrivendo a ${o.reportsEmail}. Senza account, lascia un’e-mail perché possiamo risponderti. Scrivi che cosa non va e dove si trova.`,
        `Ogni segnalazione la legge una persona. Il nostro obiettivo è decidere entro ${QUEUE_DUE_HOURS.report} ore; i casi difficili possono richiedere più tempo. Comunichiamo la decisione a chi ha segnalato e all’autore del contenuto.`,
        'Un programma automatico controlla solo una cosa: le parole sugli alcolici in offerte, storie ed eventi. Un testo così non viene pubblicato finché l’autore non lo corregge.',
        'A seconda della gravità possiamo lasciare il contenuto, rimuoverlo, annullare punti, sospendere un locale o bloccare un account. Valutiamo il contenuto, gli effetti, l’intenzione e se il fatto si ripete.',
        'Quando rimuoviamo un tuo contenuto o blocchiamo l’account, ricevi la motivazione: che cosa è successo, quale regola o legge viola, se tutto è partito da una segnalazione e come fare ricorso. Con l’account bloccato puoi ancora leggere il motivo, scaricare i tuoi dati ed eliminarlo.',
        'Se qualcuno invia spesso segnalazioni infondate, possiamo smettere di gestirle per un periodo. Prima lo avvisiamo.',
        'Se una segnalazione indica un pericolo per la vita o la sicurezza di qualcuno, avvisiamo la polizia.',
      ],
    },
    {
      id: 'odwolanie',
      title: 'Ricorso',
      body: [
        `Non sei d’accordo con una decisione, anche quella di lasciare un contenuto che hai segnalato? Scrivi a ${o.reportsEmail} entro 6 mesi. Basta dire di quale caso si tratta e perché la pensi diversamente. Non costa nulla.`,
        'Rispondiamo entro 14 giorni. Se abbiamo sbagliato, ripristiniamo il contenuto, l’account o i punti.',
        'Puoi anche presentare reclamo al presidente dell’Ufficio per le comunicazioni elettroniche (Prezes UKE), che in Polonia vigila sul regolamento sui servizi digitali, o rivolgerti al giudice. Non devi prima fare ricorso a noi.',
      ],
    },
    {
      id: 'reklamacje',
      title: 'Reclami',
      body: [
        `Qualcosa su TAPI non funziona o i punti non tornano? Scrivi a ${o.email}: che cosa è successo, quando e che cosa ti aspetti. Indica l’e-mail del tuo account.`,
        'Rispondiamo via e-mail entro 14 giorni. Se non lo facciamo, il reclamo si considera accolto.',
        'La legge polacca sui diritti dei consumatori ti garantisce un servizio conforme al contratto. Se non lo è, puoi chiederci di rimediare e, se non lo facciamo, recedere dal contratto.',
        'Se non troviamo un accordo, in Polonia il difensore locale dei consumatori aiuta gratuitamente. Puoi anche chiedere una mediazione all’Ispezione commerciale (Inspekcja Handlowa), volontaria per entrambe le parti. Se vivi in un altro paese dell’UE, può aiutarti il Centro europeo consumatori del tuo paese.',
      ],
    },
    {
      id: 'koniec',
      title: 'Fine del contratto',
      body: [
        'Puoi eliminare l’account quando vuoi e senza motivo, nella scheda “Profilo”. Così il contratto finisce.',
        `Scegli tu quando: subito oppure tra ${LIMITS.deletionDays} giorni. “Subito” non si può annullare. Se scegli ${LIMITS.deletionDays} giorni, fino a quel giorno l’account dorme: gli amici non ti vedono, le notifiche tacciono e le tue prenotazioni vengono annullate. In quel periodo puoi accedere e tenerlo, oppure eliminarlo subito. Poi sparisce per sempre.`,
        `Un’eccezione: se sei l’unica persona che gestisce un locale su TAPI, prima chiudiamo le pratiche del locale, in ${LIMITS.deletionDays} giorni al massimo.`,
        `Come consumatore puoi anche recedere dal contratto entro 14 giorni dalla creazione dell’account. Basta eliminare l’account o scrivere a ${o.email}. L’effetto è lo stesso e non paghi nulla.`,
        'Noi possiamo chiudere il contratto per un motivo serio, per esempio se chiudiamo TAPI o se qualcuno continua a violare gravemente le condizioni dopo un avviso. Lo comunichiamo almeno 30 giorni prima. Blocchiamo senza preavviso solo quando bisogna proteggere qualcuno o lo impone la legge.',
      ],
    },
    {
      id: 'odpowiedzialnosc',
      title: 'Di che cosa rispondiamo',
      body: [
        'Rispondiamo del fatto che TAPI funzioni come la descriviamo. Interruzioni ed errori capitano. Li correggiamo, e i punti persi per un nostro errore li restituiamo.',
        'Non rispondiamo di ciò che fanno i locali, gli organizzatori e gli altri ospiti. Però aiutiamo a chiarire e rimuoviamo i contenuti illeciti quando ne veniamo a conoscenza.',
        'Nulla in queste condizioni ti toglie i diritti che hai come consumatore.',
      ],
    },
    {
      id: 'zmiany',
      title: 'Modifiche alle condizioni',
      body: [
        'Possiamo cambiare le condizioni per un motivo serio: se cambia la legge, se una funzione arriva o sparisce, o se lo richiede la sicurezza.',
        'Te lo diciamo nell’app almeno 15 giorni prima e, il giorno in cui entrano in vigore, ti chiediamo di accettarle. Se non le vuoi, elimina l’account. Fino a quel giorno valgono quelle vecchie.',
      ],
    },
    {
      id: 'inne',
      title: 'Per finire',
      body: [
        'Come usiamo i tuoi dati è scritto in un’informativa sulla privacy separata.',
        'Il contratto è in polacco e segue la legge polacca. Se vivi in un altro paese dell’Unione, mantieni la protezione che ti dà la legge del tuo paese.',
        'Le versioni inglese e italiana sono traduzioni. Se differiscono da quella polacca, vale per il consumatore la versione a lui più favorevole.',
        'Scarichi l’app dallo store di Apple o di Google. Lo store ha le sue regole, ma di TAPI rispondiamo noi, non lo store.',
      ],
    },
  ],
});
