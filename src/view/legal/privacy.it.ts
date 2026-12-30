import { BOOKING, LIMITS, ROOM } from '../config/business';
import type { Content, Filled } from './types';

export const privacyIt = (o: Filled): Content => ({
  title: 'Informativa sulla privacy',
  short: [
    'Raccogliamo solo ciò che serve a far funzionare TAPI. Non vendiamo dati e non usiamo strumenti di terzi per tracciamento o pubblicità.',
    'La posizione del telefono serve a calcolare le distanze e non viene salvata. Salviamo invece ogni tocco, con il locale e l’ora, perché da lì nascono i punti.',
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
          ids: ['account', 'visits', 'coupons', 'saved', 'bookings', 'friends', 'reviews', 'notifications', 'offers', 'cases', 'security', 'letters'],
          rows: [
            [
              'Account: e-mail, nome, foto (se la aggiungi), lingua, interessi, impostazioni sulla privacy, giorno di iscrizione e di ultimo utilizzo, versione delle condizioni accettata e conferma dell’età',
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
              'Punti e coupon: storico dei punti, coupon presi e usati',
              'Conteggio corretto di punti e premi, ricerca di abusi',
              'Contratto (lett. b), nostro legittimo interesse a regole eque (lett. f)',
              'Fino all’eliminazione dell’account',
            ],
            [
              'Locali ed eventi salvati, programmi della giornata, storie viste',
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
              'Amici e serate: elenco di amici e persone bloccate, inviti, messaggi, voti, foto',
              'Organizzarsi con gli amici',
              'Contratto (lett. b)',
              `Una serata con chat e foto: ${ROOM.keepDays} giorni dopo lo sblocco delle foto. Il resto finché lo togli o elimini l’account`,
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
              'Sicurezza: codici sbagliati, limiti raggiunti, log del server con indirizzo della connessione e ora',
              'Protezione dalle frodi, ricerca di errori',
              'Legittimo interesse alla sicurezza (lett. f)',
              `Log del server: per ${o.keepLogs}`,
            ],
            ['Lettere ed e-mail inviate a noi', 'Risposta, reclami', 'Contratto (lett. b), obbligo di legge (lett. c)', `Per ${o.keepCases}`],
          ],
        },
        'Nome, e-mail e conferma dell’età sono necessari per creare l’account. Il resto è facoltativo.',
        'Nelle note della prenotazione non scrivere della tua salute se non è necessario. Un’allergia è meglio dirla al personale.',
        `Quando elimini l’account, i dati spariscono subito dall’app e dai backup entro ${o.keepBackups}. Restano solo segnalazioni e fatture, per il tempo indicato nelle tabelle. Una foto inviata e mai usata viene cancellata dopo un giorno.`,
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
        'Non controlliamo la posizione in background quando l’app è chiusa.',
        'Dalle visite si può capire dove passi il tempo. Per questo gli amici non le vedono, a meno che tu non lo attivi, e in quel caso vedono solo l’ultimo locale e il giorno, senza l’ora. Il locale non scopre mai chi ha fatto il tocco. Nel pannello dell’amministratore lo storico dei punti di una persona non mostra i locali.',
        'La base è il tuo consenso (art. 6, par. 1, lett. a GDPR). Puoi revocarlo nelle impostazioni del telefono.',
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
          'una copia delle schermate aperte di recente e i promemoria che imposti.',
        ],
        'Servono a far funzionare l’app, quindi non li chiediamo a parte. Non usiamo file o identificatori per la pubblicità.',
        'L’immagine della fotocamera serve a leggere un codice e resta sul telefono. Inviamo solo le foto che aggiungi, senza il luogo e la data salvati al loro interno.',
      ],
    },
    {
      id: 'odbiorcy',
      title: 'Chi altro vede i tuoi dati',
      body: [
        [
          'Il locale: con una prenotazione, ciò che ci scrivi; con un coupon, il nome. Di ciò che il locale fa poi con i dati della prenotazione risponde il locale.',
          'Tutti: la tua recensione con il nome e il giorno della visita. Un programma della giornata, con il tuo nome, lo vede chi riceve il link da te.',
          'Gli amici: nome, foto, livello, punti in classifica (puoi uscirne) e ciò che scrivi nella serata insieme.',
          'L’amministratore di TAPI: nel pannello nome ed e-mail sono nascosti. Li scopre solo quando serve, e ogni volta il motivo resta nel registro.',
          'Tribunali, polizia e autorità: quando lo impone la legge. Le fatture per i locali passano dal sistema polacco delle fatture elettroniche.',
        ],
        'Queste aziende ci aiutano a gestire TAPI:',
        {
          head: ['Azienda', 'Che cosa fa', 'Quali dati', 'Dove'],
          rows: [
            ['Supabase', 'Database, accesso, file', 'Tutti quelli descritti sopra', o.databaseRegion],
            [o.emailProvider, 'Invia l’e-mail con il codice di accesso', 'Indirizzo e-mail, testo del messaggio', 'Secondo il contratto con il fornitore'],
            ['Expo (650 Industries, Inc.)', 'Trasmette le notifiche', 'Token del telefono, testo della notifica', 'USA'],
            ['Apple e Google', 'Consegnano le notifiche sul telefono', 'Token del telefono, testo della notifica', 'USA e altri paesi'],
            [o.mapProvider, 'Invia il disegno della mappa', 'Indirizzo della connessione, zona della mappa che guardi', 'Secondo il contratto con il fornitore'],
            ...(o.scansMenus ? [[o.menuScanProvider, 'Legge un menu da una foto quando un locale lo chiede', 'Foto del menu', 'Secondo il contratto con il fornitore']] : []),
          ],
        },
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
          'Cancellarli: insieme all’account nella scheda “Profilo”, oppure uno per volta, per esempio una recensione.',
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
          'Le foto delle serate e i documenti dei locali non hanno un indirizzo pubblico.',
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
