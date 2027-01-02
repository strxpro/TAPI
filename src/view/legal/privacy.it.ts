import { BOOKING, CAPSULE, CROWD, GROUP, LIMITS, MOMENT, ROOM, TALK, USAGE } from '../config/business';
import type { Content, Filled } from './types';

export const privacyIt = (o: Filled): Content => ({
  title: 'Informativa sulla privacy',
  short: [
    'Raccogliamo solo ciò che serve a far funzionare TAPI. Non vendiamo dati e non usiamo strumenti di terzi per tracciamento o pubblicità.',
    'La posizione del telefono serve a calcolare le distanze e non viene salvata. Salviamo invece ogni tocco, con il locale e l’ora, perché da lì nascono i punti.',
    `Una chat la vedono solo le persone che ne fanno parte. Cancelliamo i messaggi dopo ${TALK.keepDays} giorni e il punto mandato agli amici con “Sono qui” dopo ${TALK.hereKeepHours} ore.`,
    'Il locale vede numeri, non persone. Conosce il tuo nome solo con un coupon, una prenotazione o una recensione.',
    'Gli amici non vedono le tue visite, a meno che tu non lo attivi.',
    'Mandiamo offerte sul telefono solo se accetti. Puoi cambiare idea con un tocco.',
    'Nell’app puoi scaricare i tuoi dati ed eliminare l’account.',
  ],
  sections: [
    {
      id: 'administrator',
      title: 'Chi risponde dei tuoi dati',
      body: [
        `Il titolare del trattamento è ${o.name}, ${o.address}, Polonia, partita IVA (NIP) ${o.nip}.`,
        `Per qualsiasi domanda sui dati scrivi a ${o.email} o all’indirizzo dell’azienda.`,
      ],
    },
    {
      id: 'dane',
      title: 'Quali dati, perché e per quanto tempo',
      body: [
        'Puoi guardare TAPI senza account. In quel caso non sappiamo chi sei. Se hai un account, conserviamo:',
        {
          head: ['Dati', 'Perché', 'Base giuridica (GDPR)', 'Per quanto'],
          ids: ['account', 'visits', 'coupons', 'saved', 'bookings', 'friends', 'talks', 'here', 'moments', 'capsules', 'groups', 'evenings', 'reviews', 'notifications', 'offers', 'cases', 'security', 'letters'],
          rows: [
            [
              'Account: e-mail, nome, anno di nascita o conferma dell’età, lingua, interessi, impostazioni sulla privacy, giorno di iscrizione e di ultimo utilizzo, versione delle condizioni accettata. Cognome, foto o viso disegnato, nickname, telefono, località, compleanno, due parole su di te, come ci hai trovato e con chi esci di più, se li indichi. Il cognome non lo vede nessun altro ospite e nessun locale. Le città e le lingue che ci chiedi',
              'Per farti accedere, chiamarti per nome e mostrarti TAPI a modo tuo',
              'Contratto (art. 6, par. 1, lett. b)',
              'Fino all’eliminazione dell’account',
            ],
            [
              'Visite: locale e ora di ogni tocco, punti ricevuti, serie, zone della mappa scoperte',
              'Punti, livello, mappa sotto la nebbia, diritto di recensire',
              'Contratto (lett. b)',
              'Fino all’eliminazione dell’account. Poi al locale resta solo il numero di visite, senza di te',
            ],
            [
              'Punti e coupon: storico dei punti, premi di ogni giorno, coupon presi e usati',
              'Conteggio corretto di punti e premi, ricerca di abusi',
              'Contratto (lett. b), nostro legittimo interesse a regole eque (lett. f)',
              'Fino all’eliminazione dell’account',
            ],
            [
              'Locali ed eventi salvati, le tue raccolte di locali, programmi della giornata, storie viste',
              'Per ritrovarli e per far partire le storie da quelle nuove. Un programma salvato non contiene il punto di partenza',
              'Contratto (lett. b)',
              'Finché li togli o elimini l’account',
            ],
            [
              'Prenotazioni: locale, data, ora, numero di persone, nome e, se li indichi, telefono e note',
              'Passare la prenotazione al locale, promemoria, cambi di stato',
              'Contratto (lett. b)',
              `Telefono e note: ${BOOKING.keepContactDays} giorni dopo la prenotazione. Il resto fino all’eliminazione dell’account, poi nelle statistiche del locale senza di te`,
            ],
            [
              'Amici: elenco di amici e persone bloccate, richieste, inviti, gruppi',
              'Perché possano scriverti solo gli amici e chi è nei tuoi gruppi, e perché il blocco funzioni',
              'Contratto (lett. b)',
              'Finché li togli o elimini l’account',
            ],
            [
              `Chat in due e di gruppo: messaggi, foto, messaggi vocali fino a ${TALK.voiceSeconds} secondi, reazioni, voti nei sondaggi e ciò che hai già letto`,
              'Perché un messaggio arrivi e tu possa ritrovarlo',
              'Contratto (lett. b)',
              `${TALK.keepDays} giorni dall’invio. Prima, se cancelli il messaggio o l’account`,
            ],
            [
              '“Sono qui”: un punto che indichi sulla mappa, o un locale in cui hai fatto un tocco',
              'Perché gli amici della chat sappiano dove trovarti. Solo quando lo invii',
              'Contratto (lett. b)',
              `Il punto: ${TALK.hereKeepHours} ore. Il messaggio e il nome del locale: come il resto della chat`,
            ],
            [
              'Storie per gli amici: una foto o una scritta, il locale se lo indichi, chi le ha viste e come ha risposto, a chi non le mostri',
              'Perché gli amici vedano che cosa fai, e le persone che scegli no',
              'Contratto (lett. b)',
              `${MOMENT.hours} ore, insieme all’elenco di chi l’ha vista. Se segnalata: fino alla decisione. L’elenco di chi non le vede: finché lo cambi o elimini l’account`,
            ],
            [
              'Capsula del tempo: le foto, i messaggi vocali e le parole che ci metti, chi ne fa parte, il locale e il giorno di apertura',
              'Per aprirla il giorno scelto o quando si torna nel locale',
              'Contratto (lett. b)',
              'Finché esci dalla capsula o elimini l’account. Dopo l’apertura puoi togliere anche una cosa sola',
            ],
            [
              'Gruppi aperti: tema, descrizione e località del gruppo che mostri agli altri, e le tue richieste di entrare',
              'Perché chi è nella località possa trovare il gruppo e chiedere di entrare',
              'Contratto (lett. b)',
              `La descrizione: finché il gruppo è aperto, anche se ne esci. La richiesta: fino all’accettazione, al massimo ${GROUP.askDays} giorni`,
            ],
            [
              'Serate insieme: chi viene, messaggi, voti, foto',
              'Mettersi d’accordo e condividere le foto il giorno dopo',
              'Contratto (lett. b)',
              `Tutto: ${ROOM.keepDays} giorni dopo lo sblocco delle foto`,
            ],
            [
              'Recensioni: stelle, testo, giorno della visita, nome',
              'Perché gli altri sappiano che cosa aspettarsi',
              'Contratto (lett. b)',
              'Finché togli la recensione o elimini l’account',
            ],
            [
              'Notifiche: posta nell’app e che cosa hai letto, argomenti scelti, indirizzo del telefono per le notifiche (token)',
              'Notizie su prenotazioni, punti e amici',
              'Contratto (lett. b). Autorizzi tu la visualizzazione sul telefono',
              'Il token finché disattivi le notifiche o esci. La posta fino all’eliminazione dell’account',
            ],
            [
              'Consenso alle offerte: se c’è e quando è cambiato',
              'Invio di offerte scelte in base a lingua, interessi e posti visitati',
              'Il tuo consenso (lett. a). Prova del consenso: legittimo interesse (lett. f)',
              'Inviamo finché non revochi il consenso. La registrazione resta fino all’eliminazione dell’account',
            ],
            [
              'Segnalazioni, ricorsi e decisioni motivate, anche l’e-mail di chi non ha un account, e il registro delle azioni dell’amministratore di TAPI',
              'Rimozione di contenuti illeciti, risposte, difesa in caso di pretese',
              'Obblighi del regolamento sui servizi digitali (lett. c), legittimo interesse (lett. f)',
              `Per ${o.keepCases}`,
            ],
            [
              'Sicurezza: i dispositivi con il tuo account aperto (tipo, giorno di accesso, ultimo uso), codici sbagliati, limiti raggiunti, log del server con indirizzo della connessione e ora',
              'Protezione dalle frodi, ricerca di errori',
              'Legittimo interesse alla sicurezza (lett. f)',
              `Elenco dei dispositivi: fino all’uscita dall’account. Log del server: per ${o.keepLogs}`,
            ],
            ['Lettere ed e-mail inviate a noi', 'Risposta, reclami', 'Contratto (lett. b), obbligo di legge (lett. c)', `Per ${o.keepCases}`],
          ],
        },
        'Nome, e-mail ed età sono necessari per creare l’account. Il resto è facoltativo. L’anno di nascita e il telefono del profilo li vedi solo tu; il locale riceve il telefono solo con una prenotazione.',
        'Nelle note della prenotazione non scrivere della tua salute se non è necessario. Un’allergia è meglio dirla al personale.',
        `Puoi eliminare l’account subito oppure tra ${LIMITS.deletionDays} giorni, per avere il tempo di ripensarci. Una volta eliminato, i dati spariscono subito dall’app e dai backup entro ${o.keepBackups}. Restano solo segnalazioni e fatture, per il tempo indicato nelle tabelle. Una chat in due sparisce allora anche per l’altra persona, e dai gruppi spariscono i tuoi messaggi. Una foto inviata e mai usata viene cancellata dopo un giorno.`,
      ],
    },
    {
      id: 'lokal-dane',
      title: 'Se gestisci un locale o ci lavori',
      body: [
        {
          head: ['Dati', 'Perché', 'Base giuridica (GDPR)', 'Per quanto'],
          ids: ['venue', 'proof', 'invoice'],
          rows: [
            [
              'Ruolo nel locale e giorno di ingresso, notifiche del locale, registro delle modifiche al locale',
              'Per sapere chi può fare che cosa e chi ha cambiato che cosa',
              'Contratto (lett. b), legittimo interesse (lett. f)',
              `Finché lasci il team o elimini l’account. Registro delle modifiche: per ${o.keepCases}`,
            ],
            [
              'Telefono, messaggio e documento inviati per dimostrare che il locale è tuo',
              'Verificare che il locale sia gestito dalla persona giusta',
              'Contratto (lett. b), legittimo interesse (lett. f)',
              `Per ${o.keepVenueProof} dalla decisione`,
            ],
            [
              'Dati di fatturazione, indirizzo e telefono per spedire l’espositore, ordini e piano',
              'Fattura, spedizione, contabilità',
              'Contratto (lett. b), norme fiscali (lett. c)',
              'Fatture: 5 anni dalla fine dell’anno in cui scadeva il pagamento dell’imposta',
            ],
          ],
        },
        'I dati nella scheda di un locale (nome, indirizzo, telefono, foto) sono pubblici. Un locale che nessuno gestisce ancora su TAPI lo aggiungiamo noi, da ciò che si vede sul posto o che il locale stesso ha pubblicato. Se è tuo, puoi prenderne la gestione, correggerlo o chiedere di toglierlo.',
        'Una prenotazione presa al telefono la inserisce in TAPI il locale. Di quei dati risponde il locale e noi li conserviamo per suo conto.',
      ],
    },
    {
      id: 'lokalizacja',
      title: 'Posizione',
      body: [
        'Chiediamo la posizione solo quando vuoi vedere che cosa c’è vicino o fare un tocco in un locale. Decidi tu nella finestra del telefono. TAPI funziona anche senza, solo che non mostra le distanze.',
        'Se accetti, il telefono manda la posizione insieme alla domanda, il server calcola la distanza e la dimentica subito. Non la salviamo e non la passiamo a locali o amici.',
        `C’è una sola eccezione, e dipende da te: “Sono qui” in una chat. È un singolo messaggio con un punto che indichi sulla mappa, non un tracciamento. Cancelliamo il punto dopo ${TALK.hereKeepHours} ore.`,
        'Non controlliamo la posizione in background quando l’app è chiusa.',
        'Dalle visite si può capire dove passi il tempo. Per questo gli amici non le vedono, a meno che tu non lo attivi, e in quel caso vedono solo l’ultimo locale e il giorno, senza l’ora. Il locale non scopre mai chi ha fatto il tocco. Nel pannello dell’amministratore lo storico dei punti di una persona non mostra i locali.',
        'La base è il tuo consenso (art. 6, par. 1, lett. a GDPR). Puoi revocarlo nelle impostazioni del telefono.',
      ],
    },
    {
      id: 'rozmowy',
      title: 'Le chat con gli amici',
      body: [
        [
          'Chi vede una chat: solo chi ne fa parte. Chi entra in un gruppo non vede ciò che c’era prima. In una serata insieme vede tutto.',
          'Messaggi vocali: il microfono è acceso solo mentre registri. La registrazione lascia il telefono solo quando la invii.',
          'Foto e messaggi vocali non hanno un indirizzo pubblico. Li apre solo chi può vedere il messaggio.',
          'Un messaggio cancellato: il contenuto sparisce subito per tutti. La foto o la registrazione non si può più aprire, e la eliminiamo dal server al più tardi la seconda notte.',
          'Blocco: la chat tra voi due sparisce per entrambi, con foto e messaggi vocali. Non diciamo all’altra persona il perché. Se la sblocchi, puoi rileggerla. In un gruppo non vedi più ciò che scrive, ma lei continua a vedere te.',
          'Gli altri vedono quando scrivi o registri, e che cosa hai letto. La seconda cosa si disattiva nelle impostazioni della chat, ma allora nemmeno tu vedi chi ha letto.',
          'La notifica mostra l’inizio del messaggio sulla schermata di blocco. L’anteprima si disattiva nelle impostazioni del telefono.',
        ],
        'Nel pannello di TAPI non si possono vedere le chat. Quando qualcuno segnala un messaggio, l’amministratore vede solo quello e decide se rimuoverlo.',
        'Le chat sono cifrate nel percorso tra telefono e server, ma non in modo che solo i vostri telefoni possano leggerle. Non mandare password o numeri di carte.',
      ],
    },
    {
      id: 'spolecznosc',
      title: 'Storie, capsule e gruppi',
      body: [
        [
          `La storia di un amico la vedono solo i suoi amici, per ${MOMENT.hours} ore. La tua puoi nasconderla a chi vuoi, e noi non glielo diciamo. Se indichi un locale, gli amici la vedono anche nella scheda di quel locale.`,
          'Chi pubblica una storia vede chi l’ha aperta. La risposta è un messaggio nella vostra chat: quando la storia sparisce, restano solo le parole.',
          'Capsula del tempo: prima dell’apertura il server non dà il contenuto a nessuno, nemmeno a te, e nel pannello di TAPI non si vede. Chi ne fa parte vede solo chi ha aggiunto qualcosa.',
          'Prima dell’apertura, nei dati che scarichi c’è solo che tipo di cosa hai messo e quando. Puoi riprendere le tue cose finché la capsula non è chiusa. Dopo puoi uscirne e portare via tutto ciò che è tuo.',
          'Gruppo aperto: nome, descrizione, località e numero di persone li vede chiunque abbia un account. Chi c’è dentro e che cosa scrivete lo vede solo chi ne fa parte.',
          'Quando chiedi di entrare in un gruppo, chi lo guida vede il tuo nome, la foto, il nickname e ciò che scrivi. Un rifiuto non te lo comunichiamo.',
          `Sulla mappa e sulla tua pagina gli amici vedono dove sei solo quando mandi “Sono qui” da un locale, e al massimo per ${TALK.hereShownHours} ore. Un punto per strada lì non compare mai.`,
        ],
        'Quando qualcuno segnala una storia, una cosa da una capsula aperta o un gruppo, l’amministratore vede solo quello e decide se rimuoverlo.',
        'Proteggiamo storie e capsule come le chat: sono cifrate nel percorso, ma non in modo che solo i vostri telefoni possano leggerle.',
      ],
    },
    {
      id: 'telefon',
      title: 'Che cosa resta sul telefono',
      body: [
        [
          'la chiave di accesso, nella memoria protetta del telefono,',
          'lingua, aspetto, suoni e vibrazioni,',
          'le storie viste senza account,',
          'il testo iniziato e i messaggi in attesa di rete, finché partono o esci dall’account,',
          'una copia delle schermate aperte di recente e i promemoria che imposti.',
        ],
        'Servono a far funzionare l’app, quindi non li chiediamo a parte. Non usiamo file o identificatori per la pubblicità.',
        'L’immagine della fotocamera serve a leggere un codice e resta sul telefono. Inviamo solo le foto che aggiungi, senza il luogo e la data salvati al loro interno. Il telefono non salva ciò che ti scrivono gli altri.',
      ],
    },
    {
      id: 'liczniki',
      title: 'Contatori che aiutano a migliorare TAPI',
      body: [
        'Contiamo quali parti di TAPI vengono usate. Salviamo il giorno, la località, il nome della schermata, l’azione e quante volte, per esempio: «Skoczów, mappa, aperta 3 volte».',
        `In questi numeri non ci sono il tuo account, il numero di telefono, l’ora o il locale, quindi non dicono chi ha fatto cosa. Li cancelliamo dopo ${USAGE.keepDays} giorni. Puoi disattivarli nelle Impostazioni: «Aiuta a migliorare TAPI».`,
        `Età, gusti, con chi esci, dove vivi e come ci hai trovato li vediamo solo come numeri di tutti insieme. Un gruppo con meno di ${CROWD.min} persone non viene mostrato, nemmeno a noi.`,
      ],
    },
    {
      id: 'odbiorcy',
      title: 'Chi altro vede i tuoi dati',
      body: [
        [
          'Il locale: con una prenotazione, ciò che ci scrivi; con un coupon, il nome. Di ciò che il locale fa poi con i dati della prenotazione risponde il locale.',
          'Tutti: la tua recensione con il nome e il giorno della visita. Un programma della giornata, con il tuo nome, lo vede chi riceve il link da te.',
          'Chi conosce il tuo nickname e lo scrive per intero: nome e foto, per poterti chiedere l’amicizia. Lo disattivi nelle impostazioni sulla privacy.',
          'Gli amici: nome, nickname, foto, livello, punti in classifica (puoi uscirne), il numero di locali diversi visitati, senza i nomi (lo disattivi nelle impostazioni sulla privacy), e i gruppi in comune. Ciò che invii in una chat lo vede chiunque ne faccia parte.',
          'L’amministratore di TAPI: nel pannello nome ed e-mail sono nascosti. Li scopre solo quando serve, e ogni volta il motivo resta nel registro.',
          'Tribunali, polizia e autorità: quando lo impone la legge. Le fatture per i locali passano dal sistema polacco delle fatture elettroniche.',
        ],
        'Queste aziende ci aiutano a gestire TAPI:',
        {
          head: ['Azienda', 'Che cosa fa', 'Quali dati', 'Dove'],
          rows: [
            ['Supabase', 'Database, accesso, file', 'Tutti quelli descritti sopra', o.databaseRegion],
            [o.emailProvider, 'Invia l’e-mail con il codice di accesso', 'Indirizzo e-mail, testo del messaggio', 'Secondo il contratto con il fornitore'],
            ['Expo (650 Industries, Inc.)', 'Trasmette le notifiche', 'Token del telefono, testo della notifica, anche l’inizio del messaggio di un amico', 'USA'],
            ['Apple e Google', 'Consegnano le notifiche sul telefono', 'Token del telefono, testo della notifica, anche l’inizio del messaggio di un amico', 'USA e altri paesi'],
            [o.mapProvider, 'Invia il disegno della mappa', 'Indirizzo della connessione, zona della mappa che guardi', 'Secondo il contratto con il fornitore'],
            ...(o.scansMenus ? [[o.menuScanProvider, 'Legge un menu da una foto quando un locale lo chiede', 'Foto del menu', 'Secondo il contratto con il fornitore']] : []),
          ],
        },
        ...(o.showsGoogle ? ['La scheda “Voti e foto su Google” è disegnata da Google con contenuti di Google Maps. Solo quando la apri il tuo telefono si collega a Google, che quindi vede l’indirizzo della connessione e di quale locale si tratta. Non gli diamo il tuo nome, il tuo account né la tua posizione in TAPI. Da lì valgono le norme sulla privacy di Google (policies.google.com/privacy) e i termini di Google Maps (maps.google.com/help/terms_maps).'] : []),
        'Quando apri un link a Google, a Instagram, al sito di un locale o ai biglietti, esci da TAPI. Da lì valgono le regole di quel sito.',
      ],
    },
    {
      id: 'poza-eog',
      title: 'Dati fuori dall’Europa',
      body: [
        'Alcune di queste aziende lavorano negli Stati Uniti. Trasferiamo loro i dati in base alle clausole contrattuali tipo della Commissione europea, oppure alla sua decisione di adeguatezza per gli Stati Uniti se l’azienda è nell’elenco del Data Privacy Framework.',
        `Per avere una copia delle garanzie, scrivi a ${o.email}.`,
      ],
    },
    {
      id: 'dopasowanie',
      title: 'Personalizzazione e pubblicità',
      body: [
        'Gli interessi che scegli stabiliscono l’ordine dei locali e aiutano a comporre il programma della giornata. Puoi cambiarli o cancellarli nella scheda “Profilo”.',
        'Solo con il tuo consenso scegliamo le offerte per il telefono: in base a lingua, interessi, locali visitati e tempo passato dall’ultimo tocco. Senza consenso non ti contiamo nemmeno tra i destinatari. Decidiamo noi che cosa inviare; i locali non ricevono mai un elenco di persone.',
        `Inviamo offerte al massimo ${LIMITS.broadcastsPerWeek} volte a settimana e mai tra le ${LIMITS.quietFrom} e le ${LIMITS.quietTo}.`,
        'Nessun programma automatico prende qui decisioni con effetti giuridici per te. Il blocco di un account lo decide sempre una persona.',
      ],
    },
    {
      id: 'prawa',
      title: 'I tuoi diritti',
      body: [
        [
          'Vedere e scaricare i tuoi dati: nella scheda “Profilo”, subito, in un file.',
          'Correggerli: nel profilo.',
          'Cancellarli: insieme all’account nella scheda “Profilo”, oppure uno per volta, per esempio una recensione o un messaggio.',
          'Revocare il consenso: in ogni momento. Non cambia nulla per il passato e non perdi niente.',
          'Opporti all’uso dei dati basato sul legittimo interesse, e alle offerte sempre e senza motivo.',
          'Chiederci di non usare i tuoi dati per un periodo, a parte conservarli.',
          'Trasferire i tuoi dati a un altro servizio.',
        ],
        `Per i diritti che non trovi nell’app, scrivi a ${o.email}. Rispondiamo al più tardi entro un mese. Possiamo chiederti di confermare che sei tu.`,
        'Puoi anche presentare reclamo al presidente dell’Ufficio polacco per la protezione dei dati (Prezes UODO), ul. Stanisława Moniuszki 1A, 00-014 Varsavia, uodo.gov.pl. Se vivi in un altro paese dell’Unione, puoi rivolgerti all’autorità del tuo paese, in Italia il Garante per la protezione dei dati personali.',
      ],
    },
    {
      id: 'bezpieczenstwo',
      title: 'Come proteggiamo i dati',
      body: [
        [
          'Accedi con un codice ricevuto via e-mail, quindi non c’è una password da rubare.',
          'La connessione è cifrata.',
          'A ogni richiesta il database controlla chi chiede e che cosa può vedere.',
          'Foto e messaggi vocali di chat, storie degli amici e capsule, e i documenti dei locali, non hanno un indirizzo pubblico.',
        ],
        'Se ci fosse una fuga di dati che può danneggiarti, ti scriveremmo e avviseremmo l’autorità.',
      ],
    },
    {
      id: 'wiek',
      title: 'Età',
      body: [
        `L’account è per chi ha almeno ${LIMITS.minAge} anni. Chiediamo di confermare l’età ma non controlliamo documenti. Se sai di un account di un bambino più piccolo, scrivi a ${o.email}. Lo elimineremo.`,
      ],
    },
    {
      id: 'zmiany',
      title: 'Modifiche',
      body: [
        'Se cambiamo il modo in cui usiamo i dati, te lo diciamo nell’app prima che la modifica entri in vigore. Se serve un nuovo consenso, lo chiediamo a parte.',
      ],
    },
  ],
});
