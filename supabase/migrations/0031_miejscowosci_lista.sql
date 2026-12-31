-- Miejscowości Polski i Włoch od 1000 mieszkańców (wsie, które nie są siedzibą gminy, od 1500). Zrobione przez supabase/towns/make.mjs, nie poprawiaj ręcznie.
-- Dane: GeoNames (https://www.geonames.org), licencja CC BY 4.0. Położenie zaokrąglone do około kilometra.
-- Identyfikator raz nadany zostaje na zawsze: stoi przy kontach i lokalach. Nowy kraj = nowa migracja z jego listą.

create table public.town_regions (
  code text primary key,
  country text not null check (country in ('PL', 'IT')),
  name jsonb not null
);
create table public.towns (
  id text primary key check (id ~ '^[a-z]{2}-[a-z0-9-]+$'),
  country text not null,
  region text not null references public.town_regions (code),
  name jsonb not null,
  lat double precision not null,
  lng double precision not null,
  -- Ile razy √√2 więcej niż 1000 osób: tyle wie telefon, więc obie strony liczą to samo.
  size smallint not null,
  people integer not null,
  timezone text not null,
  -- Numer w GeoNames.
  source integer not null unique
);
create index towns_place on public.towns (lat, lng);

alter table public.town_regions enable row level security;
alter table public.towns enable row level security;
revoke all on public.town_regions, public.towns from anon, authenticated;

insert into public.town_regions (code, country, name) values
  ('PL72', 'PL', jsonb_build_object('pl', 'dolnośląskie', 'en', 'Lower Silesia', 'it', 'Bassa Slesia')),
  ('PL73', 'PL', jsonb_build_object('pl', 'kujawsko-pomorskie', 'en', 'Kuyavia-Pomerania', 'it', 'Cuiavia-Pomerania')),
  ('PL74', 'PL', jsonb_build_object('pl', 'łódzkie', 'en', 'Łódź region', 'it', 'regione di Łódź')),
  ('PL75', 'PL', jsonb_build_object('pl', 'lubelskie', 'en', 'Lublin region', 'it', 'regione di Lublino')),
  ('PL76', 'PL', jsonb_build_object('pl', 'lubuskie', 'en', 'Lubusz', 'it', 'Lubusz')),
  ('PL77', 'PL', jsonb_build_object('pl', 'małopolskie', 'en', 'Lesser Poland', 'it', 'Piccola Polonia')),
  ('PL78', 'PL', jsonb_build_object('pl', 'mazowieckie', 'en', 'Mazovia', 'it', 'Masovia')),
  ('PL79', 'PL', jsonb_build_object('pl', 'opolskie', 'en', 'Opole region', 'it', 'regione di Opole')),
  ('PL80', 'PL', jsonb_build_object('pl', 'podkarpackie', 'en', 'Subcarpathia', 'it', 'Precarpazi')),
  ('PL81', 'PL', jsonb_build_object('pl', 'podlaskie', 'en', 'Podlachia', 'it', 'Podlachia')),
  ('PL82', 'PL', jsonb_build_object('pl', 'pomorskie', 'en', 'Pomerania', 'it', 'Pomerania')),
  ('PL83', 'PL', jsonb_build_object('pl', 'śląskie', 'en', 'Silesia', 'it', 'Slesia')),
  ('PL84', 'PL', jsonb_build_object('pl', 'świętokrzyskie', 'en', 'Holy Cross region', 'it', 'Santacroce')),
  ('PL85', 'PL', jsonb_build_object('pl', 'warmińsko-mazurskie', 'en', 'Warmia-Masuria', 'it', 'Varmia-Masuria')),
  ('PL86', 'PL', jsonb_build_object('pl', 'wielkopolskie', 'en', 'Greater Poland', 'it', 'Grande Polonia')),
  ('PL87', 'PL', jsonb_build_object('pl', 'zachodniopomorskie', 'en', 'West Pomerania', 'it', 'Pomerania Occidentale')),
  ('IT01', 'IT', jsonb_build_object('pl', 'Abruzja', 'en', 'Abruzzo', 'it', 'Abruzzo')),
  ('IT02', 'IT', jsonb_build_object('pl', 'Basilicata', 'en', 'Basilicata', 'it', 'Basilicata')),
  ('IT03', 'IT', jsonb_build_object('pl', 'Kalabria', 'en', 'Calabria', 'it', 'Calabria')),
  ('IT04', 'IT', jsonb_build_object('pl', 'Kampania', 'en', 'Campania', 'it', 'Campania')),
  ('IT05', 'IT', jsonb_build_object('pl', 'Emilia-Romania', 'en', 'Emilia-Romagna', 'it', 'Emilia-Romagna')),
  ('IT06', 'IT', jsonb_build_object('pl', 'Friuli-Wenecja Julijska', 'en', 'Friuli Venezia Giulia', 'it', 'Friuli Venezia Giulia')),
  ('IT07', 'IT', jsonb_build_object('pl', 'Lacjum', 'en', 'Lazio', 'it', 'Lazio')),
  ('IT08', 'IT', jsonb_build_object('pl', 'Liguria', 'en', 'Liguria', 'it', 'Liguria')),
  ('IT09', 'IT', jsonb_build_object('pl', 'Lombardia', 'en', 'Lombardy', 'it', 'Lombardia')),
  ('IT10', 'IT', jsonb_build_object('pl', 'Marche', 'en', 'Marche', 'it', 'Marche')),
  ('IT11', 'IT', jsonb_build_object('pl', 'Molise', 'en', 'Molise', 'it', 'Molise')),
  ('IT12', 'IT', jsonb_build_object('pl', 'Piemont', 'en', 'Piedmont', 'it', 'Piemonte')),
  ('IT13', 'IT', jsonb_build_object('pl', 'Apulia', 'en', 'Apulia', 'it', 'Puglia')),
  ('IT14', 'IT', jsonb_build_object('pl', 'Sardynia', 'en', 'Sardinia', 'it', 'Sardegna')),
  ('IT15', 'IT', jsonb_build_object('pl', 'Sycylia', 'en', 'Sicily', 'it', 'Sicilia')),
  ('IT16', 'IT', jsonb_build_object('pl', 'Toskania', 'en', 'Tuscany', 'it', 'Toscana')),
  ('IT17', 'IT', jsonb_build_object('pl', 'Trydent-Górna Adyga', 'en', 'Trentino-Alto Adige', 'it', 'Trentino-Alto Adige')),
  ('IT18', 'IT', jsonb_build_object('pl', 'Umbria', 'en', 'Umbria', 'it', 'Umbria')),
  ('IT19', 'IT', jsonb_build_object('pl', 'Dolina Aosty', 'en', 'Aosta Valley', 'it', 'Valle d''Aosta')),
  ('IT20', 'IT', jsonb_build_object('pl', 'Wenecja Euganejska', 'en', 'Veneto', 'it', 'Veneto'));

insert into public.towns (id, country, region, name, lat, lng, size, people, timezone, source)
select part[1], left(part[2], 2), part[2],
  case when position(';' in part[3]) > 0
    then jsonb_build_object('pl', split_part(part[3], ';', 1), 'en', split_part(part[3], ';', 2), 'it', split_part(part[3], ';', 3))
    else jsonb_build_object('pl', part[3], 'en', '', 'it', '') end,
  part[4]::double precision, part[5]::double precision, part[6]::smallint, part[7]::integer,
  case left(part[2], 2) when 'IT' then 'Europe/Rome' else 'Europe/Warsaw' end, part[8]::integer
from (select string_to_array(line, '|') as part from regexp_split_to_table($towns$it-roma|IT07|Rzym;Rome;Roma|41.89|12.51|45|2318895|3169070
pl-warszawa|PL78|Warszawa;Warsaw;Varsavia|52.23|21.01|43|1702139|756135
it-milano|IT09|Mediolan;Milan;Milano|45.46|9.19|41|1236837|3173435
it-napoli|IT04|Neapol;Naples;Napoli|40.85|14.27|40|959470|3172394
it-torino|IT12|Turyn;Turin;Torino|45.07|7.69|39|870456|3165524
pl-lodz|PL74|Łódź|51.77|19.47|38|768755|3093133
pl-krakow|PL77|Kraków;Kraków;Cracovia|50.06|19.94|38|755050|3094802
it-palermo|IT15|Palermo|38.13|13.34|37|648260|2523920
pl-wroclaw|PL72|Wrocław;Wrocław;Breslavia|51.1|17.03|37|634893|3081368
it-genova|IT08|Genua;Genoa;Genova|44.4|8.94|37|580223|3176219
pl-poznan|PL86|Poznań|52.41|16.93|37|570352|3088171
pl-gdansk|PL82|Gdańsk;Gdańsk;Danzica|54.35|18.65|35|461865|3099434
pl-szczecin|PL87|Szczecin;Szczecin;Stettino|53.43|14.55|35|407811|3083829
pl-bydgoszcz|PL73|Bydgoszcz|53.12|18.01|34|366452|3102014
it-bologna|IT05|Bolonia;Bologna;Bologna|44.49|11.34|34|366133|3181928
pl-lublin|PL75|Lublin;Lublin;Lublino|51.25|22.57|34|360044|765876
it-firenze|IT16|Florencja;Florence;Firenze|43.78|11.25|34|349296|3176959
pl-katowice|PL83|Katowice|50.26|19.03|33|317316|3096472
pl-bialystok|PL81|Białystok|53.13|23.16|33|291855|776069
it-catania|IT15|Katania;Catania;Catania|37.49|15.07|33|290927|2525068
it-bari|IT13|Bari|41.12|16.87|32|277387|3182351
pl-gdynia|PL82|Gdynia|54.52|18.53|32|253730|3099424
pl-czestochowa|PL83|Częstochowa|50.8|19.12|32|248125|3100946
pl-sosnowiec|PL83|Sosnowiec|50.29|19.1|31|227295|3085128
pl-radom|PL78|Radom|51.4|21.15|31|226794|760778
it-messina|IT15|Mesyna;Messina;Messina|38.19|15.55|31|219948|2524170
it-verona|IT20|Werona;Verona;Verona|45.43|10.98|31|219103|3164527
pl-torun|PL73|Toruń|53.01|18.6|31|208717|3083271
pl-kielce|PL84|Kielce|50.87|20.63|31|208598|769250
it-padova|IT20|Padwa;Padua;Padova|45.41|11.89|31|203725|3171728
pl-gliwice|PL83|Gliwice|50.3|18.68|31|198835|3099230
pl-zabrze|PL83|Zabrze|50.32|18.79|30|192177|3080985
pl-bytom|PL83|Bytom|50.35|18.93|30|189186|3101950
it-trieste|IT06|Triest;Trieste;Trieste|45.65|13.78|30|187056|3165185
it-brescia|IT09|Brescia|45.54|10.21|30|184826|3181554
it-prato|IT16|Prato|43.88|11.1|30|181820|3169921
it-taranto|IT13|Tarent;Taranto;Taranto|40.46|17.25|30|181082|3165926
pl-bielsko-biala|PL83|Bielsko-Biała|49.82|19.05|30|176515|3103402
pl-olsztyn|PL85|Olsztyn|53.78|20.49|30|171803|763166
it-reggio-calabria|IT03|Reggio Calabria|38.11|15.66|30|169140|2523630
it-modena|IT05|Modena|44.65|10.93|29|158886|3173331
pl-rzeszow|PL80|Rzeszów|50.04|22|29|158382|759734
it-livorno|IT16|Livorno|43.54|10.33|29|153773|3174659
it-cagliari|IT14|Cagliari|39.23|9.12|29|149257|2525473
it-mestre|IT20|Mestre|45.49|12.25|29|147662|3173529
it-parma|IT05|Parma|44.8|10.33|29|146299|3171457
pl-ruda-slaska|PL83|Ruda Śląska|50.26|18.86|29|146189|3086800
pl-rybnik|PL83|Rybnik|50.1|18.54|29|142510|3086586
it-foggia|IT13|Foggia|41.46|15.55|28|137032|3176885
it-reggio-emilia|IT05|Reggio Emilia|44.7|10.63|28|133296|3169522
pl-dabrowa-gornicza|PL83|Dąbrowa Górnicza|50.33|19.2|28|130601|3100796
pl-tychy|PL83|Tychy|50.14|18.97|28|130000|3082914
pl-opole|PL79|Opole|50.67|17.93|28|127676|3090048
pl-elblag|PL85|Elbląg|54.15|19.41|28|127558|3099759
pl-plock|PL78|Płock|52.55|19.71|28|127474|3088825
pl-walbrzych|PL72|Wałbrzych|50.77|16.28|28|127431|3082707
it-salerno|IT04|Salerno|40.68|14.79|28|125797|3168673
pl-gorzow-wielkopolski|PL76|Gorzów Wielkopolski|52.74|15.23|28|124430|3098722
pl-wloclawek|PL73|Włocławek|52.65|19.07|28|120339|3081741
it-perugia|IT18|Perugia|43.11|12.39|28|120137|3171180
it-monza|IT09|Monza|45.58|9.27|28|119618|3172629
it-rimini|IT05|Rimini|44.06|12.57|28|118673|3169361
pl-zielona-gora|PL76|Zielona Góra|51.94|15.51|28|118433|3080165
pl-tarnow|PL77|Tarnów|50.01|20.99|28|117799|757026
it-pescara|IT01|Pescara|42.46|14.2|27|116596|3171168
it-bergamo|IT09|Bergamo|45.7|9.67|27|114162|3182164
pl-chorzow|PL83|Chorzów|50.31|18.97|27|113430|3101619
pl-kalisz|PL86|Kalisz|51.76|18.09|27|108759|3096880
pl-koszalin|PL87|Koszalin|54.19|16.17|27|107450|3095049
it-vicenza|IT20|Vicenza|45.55|11.55|27|107129|3164419
pl-legnica|PL72|Legnica|51.21|16.16|27|106033|3093692
pl-grudziadz|PL73|Grudziądz|53.48|18.75|27|99486|3098218
it-bolzano|IT17|Bolzano|46.49|11.34|27|99049|3181913
pl-slupsk|PL82|Słupsk|54.46|17.03|26|98608|3085450
it-andria|IT13|Andria|41.23|16.3|26|98342|3183072
it-udine|IT06|Udine|46.07|13.24|26|97761|3165072
it-siracusa|IT15|Syrakuzy;Syracuse;Siracusa|37.08|15.29|26|97472|2523083
it-terni|IT18|Terni|42.56|12.64|26|97050|3165771
pl-jaworzno|PL83|Jaworzno|50.21|19.27|26|96541|3097333
pl-jastrzebie-zdroj|PL83|Jastrzębie Zdrój|49.96|18.57|26|95813|3097391
it-forli|IT05|Forlì|44.22|12.04|26|93638|3176746
it-novara|IT12|Novara|45.45|8.62|26|93295|3172189
it-barletta|IT13|Barletta|41.31|16.28|26|93279|3182340
it-piacenza|IT05|Piacenza|45.05|9.69|26|93228|3171058
it-ferrara|IT05|Ferrara|44.84|11.62|26|92802|3177090
it-sassari|IT14|Sassari|40.73|8.56|26|91895|3167096
it-ancona|IT10|Ankona;Ancona;Ancona|43.59|13.5|26|89994|3183089
it-la-spezia|IT08|La Spezia|44.1|9.82|26|88491|3175081
pl-jelenia-gora|PL72|Jelenia Góra|50.9|15.73|26|87310|3097257
it-torre-del-greco|IT04|Torre del Greco|40.79|14.37|26|85897|3165456
pl-nowy-sacz|PL77|Nowy Sącz|49.62|20.7|26|84376|763534
it-como|IT09|Como|45.81|9.08|25|81975|3178229
it-lucca|IT16|Lukka;Lucca;Lucca|43.84|10.5|25|81748|3174530
pl-konin|PL86|Konin|52.22|18.25|25|81258|3095321
it-ravenna|IT05|Rawenna;Ravenna;Ravenna|44.41|12.2|25|80868|3169561
it-lecce|IT13|Lecce|40.35|18.17|25|80695|3174953
it-trento|IT17|Trydent;Trento;Trento|46.07|11.12|25|80425|3165243
it-giugliano-in-campania|IT04|Giugliano in Campania|40.93|14.2|25|80269|3176059
pl-piotrkow-trybunalski|PL74|Piotrków Trybunalski|51.41|19.7|25|80128|3088972
it-busto-arsizio|IT09|Busto Arsizio|45.61|8.85|25|79519|3181355
it-lido-di-ostia|IT07|Lido di Ostia|41.73|12.28|25|79400|3174741
it-cesena|IT05|Cesena|44.14|12.24|25|79398|3178957
it-catanzaro|IT03|Catanzaro|38.88|16.6|25|78970|2525059
it-brindisi|IT13|Brindisi|40.63|17.94|25|78548|3181528
it-marsala|IT15|Marsala|37.8|12.44|25|77915|2524245
it-treviso|IT20|Treviso|45.67|12.24|25|77604|3165201
pl-inowroclaw|PL73|Inowrocław|52.8|18.26|25|77597|3097872
pl-lubin|PL72|Lubin|51.4|16.2|25|77532|3092931
it-pesaro|IT10|Pesaro|43.91|12.92|25|77241|3171173
pl-siedlce|PL78|Siedlce|52.17|22.29|25|77185|759412
it-pisa|IT16|Piza;Pisa;Pisa|43.71|10.4|25|77007|3170647
it-varese|IT09|Varese|45.82|8.83|25|76851|3164699
it-sesto-san-giovanni|IT09|Sesto San Giovanni|45.53|9.23|25|76509|3166598
it-arezzo|IT16|Arezzo|43.46|11.88|25|76346|3182884
it-latina|IT07|Latina|41.47|12.9|25|76305|3175058
pl-pila|PL86|Piła|53.15|16.74|25|75532|3089033
pl-myslowice|PL83|Mysłowice|50.21|19.17|25|75281|3091232
pl-ostrowiec-swietokrzyski|PL84|Ostrowiec Świętokrzyski|50.93|21.39|25|73989|762863
it-gela|IT15|Gela|37.07|14.24|25|73854|2524653
it-pistoia|IT16|Pistoia|43.93|10.92|25|73832|3170621
pl-siemianowice-slaskie|PL83|Siemianowice Śląskie|50.33|19.03|25|73121|3086024
pl-ostrow-wielkopolski|PL86|Ostrów Wielkopolski|51.66|17.81|25|72898|3089684
it-caserta|IT04|Caserta|41.07|14.33|25|72844|3179866
pl-stargard|PL87|Stargard|53.34|15.05|25|71224|3084840
it-cinisello-balsamo|IT09|Cinisello Balsamo|45.56|9.21|25|71109|3178671
pl-pabianice|PL74|Pabianice|51.66|19.35|25|70542|3089578
it-lamezia-terme|IT03|Lamezia Terme|38.96|16.31|25|70501|6534232
pl-gniezno|PL86|Gniezno|52.53|17.58|25|70269|3099112
pl-suwalki|PL81|Suwałki|54.11|22.93|24|69222|757718
pl-glogow|PL72|Głogów|51.66|16.08|24|68530|3099213
pl-chelm|PL75|Chełm|51.14|23.47|24|68043|774558
it-altamura|IT13|Altamura|40.83|16.55|24|67821|3183178
it-guidonia-montecelio|IT07|Guidonia Montecelio|41.99|12.72|24|67516|6534228
pl-tomaszow-mazowiecki|PL74|Tomaszów Mazowiecki|51.53|20.01|24|67197|756867
pl-przemysl|PL80|Przemyśl|49.78|22.77|24|67013|761168
it-quartu-sant-elena|IT14|Quartu Sant'Elena|39.23|9.25|24|66620|2523665
pl-stalowa-wola|PL80|Stalowa Wola|50.58|22.05|24|66495|758445
pl-zamosc|PL75|Zamość|50.72|23.25|24|66034|753866
it-pavia|IT09|Pawia;Pavia;Pavia|45.19|9.16|24|65734|3171366
it-castellammare-di-stabia|IT04|Castellammare di Stabia|40.7|14.49|24|65730|3179661
pl-kedzierzyn-kozle|PL79|Kędzierzyn-Koźle|50.35|18.23|24|65636|3096372
it-massa|IT16|Massa|44.04|10.14|24|64783|3173775
it-alessandria|IT12|Alessandria|44.91|8.61|24|64178|3183299
it-cosenza|IT03|Cosenza|39.3|16.25|24|63852|2524907
pl-lomza|PL81|Łomża|53.18|22.06|24|63723|766027
pl-leszno|PL86|Leszno|51.84|16.57|24|63565|3093524
pl-zory|PL83|Żory|50.05|18.7|24|63174|3080004
pl-belchatow|PL74|Bełchatów|51.37|19.36|24|62896|3103709
it-afragola|IT04|Afragola|40.92|14.31|24|62775|3183455
it-ragusa|IT15|Ragusa|36.93|14.72|24|61380|2523650
it-asti|IT12|Asti|44.9|8.21|24|61254|3182714
pl-mielec|PL80|Mielec|50.29|21.42|24|60993|764849
pl-tarnowskie-gory|PL83|Tarnowskie Góry|50.45|18.86|24|60938|3083440
it-grosseto|IT16|Grosseto|42.76|11.11|24|60922|3175786
pl-swidnica|PL72|Świdnica|50.84|16.49|24|60351|3084093
pl-tczew|PL82|Tczew|54.09|18.78|24|60133|3083426
pl-piekary-slaskie|PL83|Piekary Śląskie|50.38|18.93|24|59757|3089125
it-cremona|IT09|Cremona|45.13|10.02|24|59561|3177838
it-molfetta|IT13|Molfetta|41.2|16.6|24|59557|3173287
it-trapani|IT15|Trapani|38.02|12.54|23|58681|2522876
it-carrara|IT16|Carrara|44.08|10.1|23|58666|3180423
pl-raciborz|PL83|Racibórz|50.09|18.22|23|58464|3087584
it-casoria|IT04|Casoria|40.91|14.29|23|58456|3179806
it-savona|IT08|Savona|44.31|8.48|23|58283|3167022
pl-bedzin|PL83|Będzin|50.33|19.13|23|58236|3103719
pl-zgierz|PL74|Zgierz|51.86|19.41|23|58036|3080251
it-vigevano|IT09|Vigevano|45.31|8.85|23|57970|3164376
it-legnano|IT09|Legnano|45.6|8.92|23|57589|3174921
pl-biala-podlaska|PL75|Biała Podlaska|52.03|23.12|23|57541|776175
it-caltanissetta|IT15|Caltanissetta|37.49|14.06|23|56715|2525448
it-potenza|IT02|Potenza|40.64|15.81|23|56433|3170027
pl-elk|PL85|Ełk|53.83|22.36|23|55769|772621
it-portici|IT04|Portici|40.82|14.34|23|55765|3170116
pl-swietochlowice|PL83|Świętochłowice|50.3|18.92|23|55600|3083988
pl-pruszkow|PL78|Pruszków|52.17|20.81|23|55371|761228
it-matera|IT02|Matera|40.67|16.6|23|54891|3173721
it-san-severo|IT13|San Severo|41.69|15.38|23|54880|3167731
it-cerignola|IT13|Cerignola|41.27|15.9|23|54056|3179075
it-trani|IT13|Trani|41.28|16.41|23|53981|3165322
pl-ostroleka|PL78|Ostrołęka|53.09|21.58|23|53740|762909
pl-starachowice|PL84|Starachowice|51.04|21.07|23|53739|758390
it-bisceglie|IT13|Bisceglie|41.24|16.5|23|53648|3182007
it-acerra|IT04|Acerra|40.94|14.37|23|53578|3183541
it-ercolano|IT04|Ercolano|40.81|14.35|23|53576|3177363
pl-zawiercie|PL83|Zawiercie|50.49|19.42|23|53159|3080526
it-carpi-centro|IT05|Carpi Centro|44.78|10.88|23|53024|3180445
it-imola|IT05|Imola|44.36|11.71|23|52981|3175537
it-bagheria|IT15|Bagheria|38.08|13.51|23|52952|2525628
it-manfredonia|IT13|Manfredonia|41.63|15.92|23|52911|3174092
it-aversa|IT04|Aversa|40.97|14.21|23|52830|3182640
it-bitonto|IT13|Bitonto|41.11|16.69|23|51661|3181995
it-venezia|IT20|Wenecja;Venice;Venezia|45.44|12.33|23|51298|3164603
it-vittoria|IT15|Vittoria|36.95|14.53|23|50852|2522713
pl-legionowo|PL78|Legionowo|52.4|20.93|23|50786|766555
pl-tarnobrzeg|PL80|Tarnobrzeg|50.57|21.68|23|50459|757033
it-gallarate|IT09|Gallarate|45.66|8.79|23|50439|3176391
it-marano-di-napoli|IT04|Marano di Napoli|40.9|14.19|23|49920|3174021
it-pordenone|IT06|Pordenone|45.96|12.66|23|49878|3170147
pl-pulawy|PL75|Puławy|51.42|21.97|23|49759|760924
pl-wodzislaw-slaski|PL83|Wodzisław Śląski|50|18.47|23|49521|3081677
it-acireale|IT15|Acireale|37.61|15.17|23|49477|2525790
pl-skarzysko-kamienna|PL84|Skarżysko-Kamienna|51.11|20.87|23|49410|759141
it-scafati|IT04|Scafati|40.76|14.54|22|49264|3167010
pl-radomsko|PL74|Radomsko|51.07|19.44|22|49175|3087497
it-moncalieri|IT12|Moncalieri|45|7.68|22|49153|3173180
it-viareggio|IT16|Viareggio|43.87|10.25|22|49099|3164433
pl-skierniewice|PL74|Skierniewice|51.95|20.16|22|49042|759123
it-benevento|IT04|Benewent;Benevento;Benevento|41.13|14.78|22|48931|3182179
it-crotone|IT03|Crotone|39.08|17.13|22|48704|2524881
it-velletri|IT07|Velletri|41.69|12.78|22|48443|3164630
pl-kutno|PL74|Kutno|52.23|19.36|22|48323|3094170
pl-starogard-gdanski|PL82|Starogard Gdański|53.96|18.53|22|48202|3084826
it-cava-de-tirreni|IT04|Cava Dè Tirreni|40.7|14.71|22|48127|3179337
it-avellino|IT04|Avellino|40.91|14.79|22|48104|3182650
pl-krosno|PL80|Krosno|49.69|21.77|22|47784|767470
it-foligno|IT18|Foligno|42.95|12.7|22|47747|3176854
it-nichelino|IT12|Nichelino|45|7.65|22|47605|3172269
it-civitavecchia|IT07|Civitavecchia|42.09|11.8|22|47543|3178587
pl-debica|PL80|Dębica|50.05|21.41|22|47366|773380
pl-nysa|PL79|Nysa|50.47|17.33|22|47283|3090436
it-viterbo|IT07|Viterbo|42.42|12.11|22|47134|3164039
it-battipaglia|IT04|Battipaglia|40.61|14.98|22|47104|3182272
it-rho|IT09|Rho|45.53|9.04|22|47086|3169447
it-san-remo|IT08|San Remo|43.82|7.78|22|47043|3167777
pl-wejherowo|PL82|Wejherowo|54.61|18.24|22|46820|3082473
it-lecco|IT09|Lecco|45.86|9.4|22|46580|3174945
it-collegno|IT12|Collegno|45.08|7.57|22|46524|3178388
it-corato|IT13|Corato|41.15|16.41|22|46505|3178131
pl-ciechanow|PL78|Ciechanów|52.88|20.62|22|46438|774208
it-cuneo|IT12|Cuneo|44.39|7.55|22|46416|3177700
it-paderno-dugnano|IT09|Paderno Dugnano|45.57|9.16|22|46235|3171737
it-rivoli|IT12|Rivoli|45.07|7.51|22|46031|3169231
it-paterno|IT15|Paternò|37.57|14.9|22|46030|2523866
it-mazara-del-vallo|IT15|Mazara del Vallo|37.66|12.59|22|45953|2524205
it-san-benedetto-del-tronto|IT10|San Benedetto del Tronto|42.96|13.88|22|45873|3168550
it-casalnuovo-di-napoli|IT04|Casalnuovo di Napoli|40.91|14.34|22|45796|3180172
it-cologno-monzese|IT09|Cologno Monzese|45.53|9.28|22|45786|3178283
it-sesto-fiorentino|IT16|Sesto Fiorentino|43.83|11.2|22|45656|3166601
it-vercelli|IT12|Vercelli|45.32|8.42|22|45593|3164565
it-pozzuoli|IT04|Pozzuoli|40.84|14.1|22|45575|3169984
it-misterbianco|IT15|Misterbianco|37.52|15.01|22|45542|2524123
it-san-giorgio-a-cremano|IT04|San Giorgio a Cremano|40.83|14.34|22|45463|3168309
it-anzio|IT07|Anzio|41.45|12.62|22|45403|3183005
it-nocera-inferiore|IT04|Nocera Inferiore|40.75|14.65|22|45086|3172244
it-scandicci|IT16|Scandicci|43.75|11.19|22|44951|3166988
pl-rumia|PL82|Rumia|54.57|18.39|22|44791|3086706
it-nettuno|IT07|Nettuno|41.46|12.66|22|44756|3172287
pl-zdunska-wola|PL74|Zduńska Wola|51.6|18.94|22|44515|3080414
it-frosinone|IT07|Frosinone|41.64|13.34|22|44505|3176515
it-chieti|IT01|Chieti|42.35|14.16|22|44444|3178796
pl-sieradz|PL74|Sieradz|51.6|18.73|22|44436|3085978
it-alcamo|IT15|Alcamo|37.98|12.96|22|44431|2525755
pl-kolobrzeg|PL87|Kołobrzeg|54.18|15.58|22|44377|3095795
it-settimo-torinese|IT12|Settimo Torinese|45.14|7.77|22|44122|3166576
it-torre-annunziata|IT04|Torre Annunziata|40.75|14.45|22|43521|3165475
pl-otwock|PL78|Otwock|52.11|21.26|22|43388|762788
it-biella|IT12|Biella|45.56|8.06|22|43030|3182043
it-olbia|IT14|Olbia|40.92|9.5|22|42930|3172087
it-siena|IT16|Siena|43.32|11.33|22|42867|3166548
it-seregno|IT09|Seregno|45.65|9.21|22|42760|3166711
it-gravina-in-puglia|IT13|Gravina in Puglia|40.82|16.42|22|42210|3175860
it-chioggia|IT20|Chioggia|45.22|12.28|22|41897|3178784
it-ascoli-piceno|IT10|Ascoli Piceno|42.85|13.57|22|41741|3182749
it-faenza|IT05|Faenza|44.29|11.88|22|41714|3177300
it-civitanova-marche|IT10|Civitanova Marche|43.3|13.72|21|41205|3170102
pl-zyrardow|PL78|Żyrardów|52.05|20.45|21|41179|752967
pl-oswiecim|PL77|Oświęcim|50.03|19.21|21|41143|3089658
it-modica|IT15|Modica|36.86|14.76|21|41126|2524119
it-capannori|IT16|Capannori|43.84|10.57|21|41116|3180733
it-aprilia|IT07|Aprilia|41.59|12.65|21|41094|3182957
pl-swinoujscie|PL87|Świnoujście|53.91|14.25|21|40919|3083955
it-lodi|IT09|Lodi|45.31|9.5|21|40767|3174638
pl-boleslawiec|PL72|Bolesławiec|51.26|15.57|21|40682|3102987
it-cascina|IT16|Cascina|43.68|10.55|21|40512|3179977
pl-nowa-sol|PL76|Nowa Sól|51.8|15.72|21|40354|3090764
it-desio|IT09|Desio|45.62|9.2|21|40337|3177608
it-marcianise|IT04|Marcianise|41.03|14.3|21|40239|3173995
pl-sopot|PL82|Sopot|54.44|18.56|21|40142|3085151
pl-jaroslaw|PL80|Jarosław|50.02|22.68|21|40134|770380
pl-swidnik|PL75|Świdnik|51.22|22.7|21|40050|757692
it-nicastro|IT03|Nicastro|38.97|16.31|21|40000|2524013
pl-chrzanow|PL77|Chrzanów|50.14|19.4|21|39973|3101547
pl-knurow|PL83|Knurów|50.22|18.65|21|39744|3095971
it-rozzano|IT09|Rozzano|45.38|9.16|21|39731|3168837
it-campobasso|IT11|Campobasso|41.56|14.67|21|39723|3180991
pl-sanok|PL80|Sanok|49.56|22.21|21|39684|759591
pl-chojnice|PL82|Chojnice|53.7|17.56|21|39407|3101672
it-rovigo|IT20|Rovigo|45.07|11.79|21|39347|3168843
it-mantova|IT09|Mantua;Mantua;Mantova|45.16|10.8|21|39260|3174051
it-rieti|IT07|Rieti|42.4|12.86|21|39068|3169412
it-fano|IT10|Fano|43.84|13.02|21|38999|3177219
it-pomigliano-d-arco|IT04|Pomigliano d'Arco|40.91|14.38|21|38921|3170341
pl-mikolow|PL83|Mikołów|50.17|18.9|21|38821|3091831
pl-zary|PL76|Żary|51.64|15.14|21|38779|3080644
it-imperia|IT08|Imperia|43.89|8.04|21|38675|3175532
pl-malbork|PL82|Malbork|54.04|19.03|21|38655|3092472
pl-szczecinek|PL87|Szczecinek|53.71|16.7|21|38496|3083826
pl-sochaczew|PL78|Sochaczew|52.23|20.24|21|38267|758682
pl-brzeg|PL79|Brzeg|50.86|17.47|21|38259|3102459
it-bassano-del-grappa|IT20|Bassano del Grappa|45.77|11.73|21|38224|3182297
it-saronno|IT09|Saronno|45.63|9.04|21|38099|3167113
it-marino|IT07|Marino|41.77|12.66|21|38013|3173914
pl-jaslo|PL80|Jasło|49.75|21.47|21|37851|770293
it-avezzano|IT01|Avezzano|42.03|13.43|21|37808|3182636
pl-olkusz|PL77|Olkusz|50.28|19.57|21|37744|3090146
it-monopoli|IT13|Monopoli|40.95|17.3|21|37738|3173131
it-martina-franca|IT13|Martina Franca|40.7|17.34|21|37685|3173841
it-quarto|IT04|Quarto|40.88|14.14|21|37683|6534256
pl-kwidzyn|PL82|Kwidzyn|53.72|18.93|21|37601|3094086
it-lissone|IT09|Lissone|45.61|9.24|21|37353|3174679
it-cantu|IT09|Cantù|45.74|9.13|21|37273|3180758
it-monterotondo|IT07|Monterotondo|42.05|12.62|21|37225|3172768
pl-minsk-mazowiecki|PL78|Mińsk Mazowiecki|52.18|21.57|21|37027|764679
it-cesano-maderno|IT09|Cesano Maderno|45.63|9.15|21|36986|3178972
it-jesi|IT10|Jesi|43.52|13.24|21|36985|3175628
pl-olesnica|PL72|Oleśnica|51.21|17.39|21|36956|3090170
it-melito-di-napoli|IT04|Melito di Napoli|40.92|14.23|21|36933|3173614
it-sassuolo|IT05|Sassuolo|44.54|10.78|21|36926|3167053
it-sciacca|IT15|Sciacca|37.51|13.08|21|36897|2523194
pl-wolomin|PL78|Wołomin|52.34|21.24|21|36592|754800
it-licata|IT15|Licata|37.1|13.94|21|36537|2524393
it-modugno|IT13|Modugno|41.08|16.78|21|36384|3173326
pl-piaseczno|PL78|Piaseczno|52.08|21.02|21|36278|762423
it-teramo|IT01|Teramo|42.66|13.7|21|36099|3165803
it-voghera|IT09|Voghera|44.99|9.01|21|36054|3163995
it-nuoro|IT14|Nuoro|40.32|9.33|21|35948|3172154
pl-krasnik|PL75|Kraśnik|50.92|22.23|21|35834|767623
pl-cieszyn|PL83|Cieszyn|49.75|18.63|21|35586|3101321
it-caltagirone|IT15|Caltagirone|37.24|14.52|21|35371|2525450
it-lanciano|IT01|Lanciano|42.23|14.39|21|35251|3175173
it-bollate|IT09|Bollate|45.55|9.12|21|35235|3181931
it-ciampino|IT07|Ciampino|41.8|12.6|21|35174|3178738
pl-lebork|PL82|Lębork|54.54|17.75|21|35161|3093739
it-carini|IT15|Carini|38.13|13.18|21|35082|2525350
it-arzano|IT04|Arzano|40.91|14.27|21|34933|3182765
pl-czechowice-dziedzice|PL83|Czechowice-Dziedzice|49.91|19|20|34703|3101076
it-gorizia|IT06|Gorycja;Gorizia;Gorizia|45.94|13.62|20|34646|3175986
it-caivano|IT04|Caivano|40.96|14.31|20|34604|3181258
it-barcellona-pozzo-di-gotto|IT15|Barcellona Pozzo di Gotto|38.15|15.21|20|34598|2525597
it-fiumicino|IT07|Fiumicino|41.77|12.24|20|34556|3176923
it-maddaloni|IT04|Maddaloni|41.04|14.38|20|34546|3174358
it-adrano|IT15|Adrano|37.66|14.83|20|34446|2525769
it-empoli|IT16|Empoli|43.72|10.95|20|34394|3177400
pl-police|PL87|Police|53.55|14.57|20|34350|3088461
pl-czeladz|PL83|Czeladź|50.32|19.08|20|34308|3101057
it-alghero|IT14|Alghero|40.56|8.32|20|34261|3183284
it-mugnano-di-napoli|IT04|Mugnano di Napoli|40.91|14.21|20|34231|3172472
it-ladispoli|IT07|Ladispoli|41.95|12.08|20|34204|3175298
it-pioltello|IT09|Pioltello|45.5|9.33|20|34203|3170676
pl-dzierzoniow|PL72|Dzierżoniów|50.73|16.65|20|34168|3099828
it-rovereto|IT17|Rovereto|45.89|11.04|20|34152|3168854
it-casalecchio-di-reno|IT05|Casalecchio di Reno|44.48|11.27|20|33789|3180224
pl-nowy-targ|PL77|Nowy Targ|49.48|20.03|20|33763|763523
it-schio|IT20|Schio|45.71|11.36|20|33740|3166917
it-l-aquila|IT01|L'Aquila|42.35|13.4|20|33691|3175121
it-corsico|IT09|Corsico|45.43|9.11|20|33669|3178004
it-sant-antimo|IT04|Sant'Antimo|40.94|14.23|20|33561|3167419
it-venaria-reale|IT12|Venaria Reale|45.13|7.63|20|33531|3164617
pl-ostroda|PL85|Ostróda|53.7|19.96|20|33524|3089779
it-merano|IT17|Merano|46.67|11.16|20|33453|3173577
it-francavilla-fontana|IT13|Francavilla Fontana|40.53|17.59|20|33415|3176603
pl-myszkow|PL83|Myszków|50.58|19.32|20|33273|3091217
pl-zgorzelec|PL72|Zgorzelec|51.15|15.01|20|33247|3080231
it-grugliasco|IT12|Grugliasco|45.07|7.58|20|33100|3175755
it-brugherio|IT09|Brugherio|45.55|9.3|20|33061|3181495
it-canicatti|IT15|Canicattì|37.36|13.85|20|32918|2525405
it-mira-taglio|IT20|Mira Taglio|45.43|12.13|20|32881|3173385
it-campi-bisenzio|IT16|Campi Bisenzio|43.82|11.13|20|32871|3181018
it-pagani|IT04|Pagani|40.74|14.61|20|32835|3171703
it-san-dona-di-piave|IT20|San Donà di Piave|45.63|12.57|20|32819|3168429
it-riccione|IT05|Riccione|44|12.66|20|32744|3169424
pl-ilawa|PL85|Iława|53.6|19.57|20|32557|3097902
it-agrigento|IT15|Agrigento|37.31|13.58|20|32514|2525764
it-somma-vesuviana|IT04|Somma Vesuviana|40.87|14.44|20|32484|3166404
it-aosta|IT19|Aosta|45.74|7.32|20|32295|3182997
it-lucera|IT13|Lucera|41.51|15.34|20|32222|3174526
it-chieri|IT12|Chieri|45.01|7.82|20|32169|3178818
pl-zywiec|PL83|Żywiec|49.69|19.19|20|32132|3079855
it-favara|IT15|Favara|37.32|13.66|20|32110|2524786
it-limbiate|IT09|Limbiate|45.6|9.13|20|32062|3174719
it-milazzo|IT15|Milazzo|38.22|15.24|20|31771|2524155
it-santa-maria-capua-vetere|IT04|Santa Maria Capua Vetere|41.08|14.25|20|31743|3167561
it-angri|IT04|Angri|40.74|14.57|20|31632|3183063
it-crema|IT09|Crema|45.36|9.68|20|31481|3177841
it-grottaglie|IT13|Grottaglie|40.54|17.44|20|31320|3175773
it-casale-monferrato|IT12|Casale Monferrato|45.13|8.45|20|31275|3180208
it-verbania|IT12|Verbania|45.92|8.55|20|31070|6457398
it-san-giuliano-milanese|IT09|San Giuliano Milanese|45.39|9.29|20|31050|3168222
it-termoli|IT11|Termoli|42|14.99|20|31044|3165773
it-terracina|IT07|Terracina|41.29|13.24|20|30980|3165762
pl-olawa|PL72|Oława|50.95|17.29|20|30898|3090205
it-senigallia|IT10|Senigallia|43.72|13.21|20|30882|3166740
it-massafra|IT13|Massafra|40.59|17.12|20|30875|3173762
it-pinerolo|IT12|Pinerolo|44.89|7.33|20|30866|3170694
it-macerata|IT10|Macerata|43.3|13.45|20|30842|3174380
pl-bielawa|PL72|Bielawa|50.69|16.62|20|30824|3103476
it-conegliano|IT20|Conegliano|45.89|12.3|20|30765|3178197
it-augusta|IT15|Augusta|37.24|15.22|20|30723|2525646
it-abbiategrasso|IT09|Abbiategrasso|45.4|8.92|20|30659|3183573
pl-lukow|PL75|Łuków|51.93|22.38|20|30465|765749
pl-srem|PL86|Śrem|52.09|17.02|20|30404|3085056
it-vasto|IT01|Vasto|42.11|14.71|20|30367|3164672
it-piombino|IT16|Piombino|42.93|10.53|20|30103|3170674
it-canosa-di-puglia|IT13|Canosa di Puglia|41.22|16.07|20|30046|3180792
pl-gizycko|PL85|Giżycko|54.04|21.76|20|29972|772195
it-mascalucia|IT15|Mascalucia|37.57|15.05|20|29910|2524236
it-marigliano|IT04|Marigliano|40.92|14.46|20|29901|3173945
it-frattamaggiore|IT04|Frattamaggiore|40.94|14.28|20|29822|3176561
pl-lowicz|PL74|Łowicz|52.11|19.95|20|29809|3093066
it-san-paolo|IT13|San Paolo|41.12|16.79|20|29800|8948703
pl-augustow|PL81|Augustów|53.84|22.98|20|29752|776597
it-nardo|IT13|Nardò|40.18|18.03|20|29668|3172379
pl-turek|PL86|Turek|52.02|18.5|20|29533|3082998
pl-mlawa|PL78|Mława|53.11|20.38|20|29398|764634
pl-krotoszyn|PL86|Krotoszyn|51.7|17.44|19|29231|3094625
pl-bochnia|PL77|Bochnia|49.97|20.43|19|29184|775758
it-monterusciello|IT04|Monterusciello|40.87|14.08|19|29125|8948704
it-gragnano|IT04|Gragnano|40.69|14.52|19|29082|3175952
it-cernusco-sul-naviglio|IT09|Cernusco sul Naviglio|45.53|9.33|19|29078|3179066
pl-swarzedz|PL86|Swarzędz|52.41|17.09|19|29010|3084130
it-pallanza-intra-suna|IT12|Pallanza-Intra-Suna|45.94|8.57|19|28911|3175500
it-sarno|IT04|Sarno|40.81|14.62|19|28837|3167116
pl-czerwionka-leszczyny|PL83|Czerwionka-Leszczyny|50.15|18.68|19|28740|3100974
it-partinico|IT15|Partinico|38.05|13.12|19|28708|2523871
pl-wrzesnia|PL86|Września|52.33|17.57|19|28703|3081324
it-avola|IT15|Avola|36.91|15.14|19|28666|2525643
pl-gorlice|PL77|Gorlice|49.66|21.16|19|28609|771804
it-formia|IT07|Formia|41.26|13.61|19|28521|3176738
pl-gierloz|PL85|Gierłoż|54.08|21.5|19|28351|772227
it-san-donato-milanese|IT09|San Donato Milanese|45.41|9.27|19|28351|3168414
it-segrate|IT09|Segrate|45.49|9.3|19|28296|3166808
pl-ketrzyn|PL85|Kętrzyn|54.08|21.38|19|28171|769274
it-castelvetrano|IT15|Castelvetrano|37.68|12.79|19|28072|2525083
pl-klodzko|PL72|Kłodzko|50.43|16.66|19|27941|3096053
pl-nowy-dwor-mazowiecki|PL78|Nowy Dwór Mazowiecki|52.43|20.72|19|27633|763556
pl-zakopane|PL77|Zakopane|49.3|19.95|19|27580|3080866
it-manduria|IT13|Manduria|40.4|17.64|19|27411|3174096
it-cisterna-di-latina|IT07|Cisterna di Latina|41.59|12.83|19|27362|3178631
pl-brodnica|PL73|Brodnica|53.26|19.4|19|27341|3102627
it-rapallo|IT08|Rapallo|44.35|9.23|19|26993|3169602
pl-bilgoraj|PL75|Biłgoraj|50.54|22.72|19|26987|775922
it-niscemi|IT15|Niscemi|37.15|14.39|19|26893|2524006
it-san-giuseppe-vesuviano|IT04|San Giuseppe Vesuviano|40.84|14.5|19|26888|3168209
it-boscoreale|IT04|Boscoreale|40.77|14.48|19|26861|3181683
it-triggiano|IT13|Triggiano|41.07|16.93|19|26811|3165178
it-camaiore|IT16|Camaiore|43.94|10.3|19|26746|3181125
it-monfalcone|IT06|Monfalcone|45.8|13.53|19|26706|3173153
pl-grodzisk-mazowiecki|PL78|Grodzisk Mazowiecki|52.1|20.63|19|26684|771401
it-albano-laziale|IT07|Albano Laziale|41.73|12.66|19|26684|3183356
it-montebelluna|IT20|Montebelluna|45.78|12.05|19|26670|3173029
it-fondi|IT07|Fondi|41.36|13.43|19|26634|3176843
pl-wyszkow|PL78|Wyszków|52.59|21.46|19|26628|754454
it-chiavari|IT08|Chiavari|44.32|9.32|19|26572|3178832
it-gravina-di-catania|IT15|Gravina di Catania|37.56|15.06|19|26524|6534275
it-mesagne|IT13|Mesagne|40.56|17.81|19|26497|3173537
pl-bielsk-podlaski|PL81|Bielsk Podlaski|52.77|23.19|19|26493|775986
pl-lubon|PL86|Luboń|52.35|16.89|19|26431|3092856
it-san-miniato-basso|IT16|San Miniato Basso|43.69|10.84|19|26365|3167954
it-parabiago|IT09|Parabiago|45.56|8.95|19|26364|3171484
it-formigine|IT05|Formigine|44.57|10.85|19|26324|3176733
it-comiso|IT15|Comiso|36.95|14.61|19|26298|2524955
pl-zagan|PL76|Żagań|51.62|15.31|19|26251|3080944
it-eboli|IT04|Eboli|40.62|15.06|19|26183|3177438
it-san-giovanni-rotondo|IT13|San Giovanni Rotondo|41.71|15.73|19|26179|3168234
it-romano-banco|IT09|Romano Banco|45.42|9.11|19|26163|8948705
it-mondragone|IT04|Mondragone|41.11|13.89|19|26076|3173160
pl-szczytno|PL85|Szczytno|53.56|20.99|19|26044|757357
pl-kluczbork|PL79|Kluczbork|50.97|18.22|19|25978|3096003
it-garbagnate-milanese|IT09|Garbagnate Milanese|45.57|9.08|19|25974|3176322
pl-walcz|PL87|Wałcz|53.28|16.47|19|25971|3082704
it-novi-ligure|IT12|Novi Ligure|44.76|8.79|19|25957|3172170
it-falconara-marittima|IT10|Falconara Marittima|43.63|13.4|19|25948|3177250
pl-swiecie|PL73|Świecie|53.41|18.45|19|25843|3084074
it-terlizzi|IT13|Terlizzi|41.13|16.55|19|25811|3165788
it-bresso|IT09|Bresso|45.54|9.19|19|25712|3181548
pl-jarocin|PL86|Jarocin|51.97|17.5|19|25665|3097528
pl-bartoszyce|PL85|Bartoszyce|54.25|20.81|19|25660|776337
it-bacoli|IT04|Bacoli|40.8|14.07|19|25590|3182599
it-castelfranco-veneto|IT20|Castelfranco Veneto|45.67|11.93|19|25545|3179684
pl-pszczyna|PL83|Pszczyna|49.98|18.95|19|25288|3087705
it-assemini|IT14|Assemini|39.29|9|19|25257|2525655
pl-sandomierz|PL84|Sandomierz|50.68|21.75|19|25087|759603
it-villaricca|IT04|Villaricca|40.92|14.19|19|25074|3164153
it-belluno|IT20|Belluno|46.14|12.22|19|25064|3182210
it-lainate|IT09|Lainate|45.57|9.03|19|25011|3175238
it-marina-di-carrara|IT16|Marina di Carrara|44.04|10.04|19|25000|3173935
it-treviglio|IT09|Treviglio|45.52|9.59|19|24937|3165207
it-alba|IT12|Alba|44.7|8.03|19|24923|3183364
it-santeramo-in-colle|IT13|Santeramo in Colle|40.79|16.76|19|24922|3167327
it-vittorio-veneto|IT20|Vittorio Veneto|45.98|12.3|19|24789|3164028
pl-nowa-ruda|PL72|Nowa Ruda|50.58|16.5|19|24753|3090768
it-orta-di-atella|IT04|Orta di Atella|40.96|14.27|19|24750|6534264
it-mola-di-bari|IT13|Mola di Bari|41.06|17.09|19|24682|3173302
it-aci-catena|IT15|Aci Catena|37.61|15.14|18|24663|2525791
it-oristano|IT14|Oristano|39.9|8.59|18|24641|2523964
pl-wagrowiec|PL86|Wągrowiec|52.81|17.2|18|24428|3082712
pl-wielun|PL74|Wieluń|51.22|18.57|18|24384|3082197
it-giussano|IT09|Giussano|45.7|9.21|18|24357|3176041
pl-bialogard|PL87|Białogard|54.01|15.99|18|24265|3103556
it-gioia-del-colle|IT13|Gioia del Colle|40.8|16.92|18|24184|3176090
it-ostuni|IT13|Ostuni|40.73|17.58|18|24157|3171786
it-giarre|IT15|Giarre|37.72|15.18|18|24138|2524618
pl-lubliniec|PL83|Lubliniec|50.67|18.68|18|24133|3092906
it-lentini|IT15|Lentini|37.29|15|18|24102|2524410
it-nola|IT04|Nola|40.93|14.53|18|24101|3172227
pl-koscian|PL86|Kościan|52.09|16.65|18|24096|3095151
it-bra|IT12|Bra|44.7|7.85|18|24072|3181631
it-ruvo-di-puglia|IT13|Ruvo di Puglia|41.12|16.48|18|23938|3168770
it-pompei|IT04|Pompeje;Pompeii;Pompei|40.75|14.5|18|23902|3170335
it-casa-santa|IT15|Casa Santa|38.03|12.55|18|23880|8948706
pl-jawor|PL72|Jawor|51.05|16.19|18|23865|3097367
it-rossano-stazione|IT03|Rossano Stazione|39.6|16.63|18|23824|2523577
it-sora|IT07|Sora|41.72|13.61|18|23758|3166387
it-qualiano|IT04|Qualiano|40.92|14.15|18|23752|3169724
it-lumezzane|IT09|Lumezzane|45.65|10.26|18|23712|6534216
it-spinea-orgnano|IT20|Spinea-Orgnano|45.49|12.16|18|23710|3219114
it-putignano|IT13|Putignano|40.85|17.12|18|23661|3169742
pl-skawina|PL77|Skawina|49.98|19.83|18|23647|3085807
pl-pruszcz-gdanski|PL82|Pruszcz Gdański|54.26|18.64|18|23618|3088034
it-seriate|IT09|Seriate|45.69|9.72|18|23552|3166706
pl-kolo|PL86|Koło|52.2|18.64|18|23493|3095797
it-copertino|IT13|Copertino|40.27|18.05|18|23489|3178141
pl-zabki|PL78|Ząbki|52.29|21.11|18|23473|754351
it-nocera-superiore|IT04|Nocera Superiore|40.74|14.67|18|23452|3172243
it-ottaviano|IT04|Ottaviano|40.85|14.48|18|23396|3171778
it-cesano-boscone|IT09|Cesano Boscone|45.44|9.09|18|23368|6534280
pl-koscierzyna|PL82|Kościerzyna|54.12|17.98|18|23361|3095126
pl-prudnik|PL79|Prudnik|50.32|17.57|18|23343|3088065
pl-piastow|PL78|Piastów|52.18|20.84|18|23290|762381
it-selargius|IT14|Selargius|39.26|9.16|18|23285|2523166
it-ivrea|IT12|Ivrea|45.47|7.88|18|23278|3175384
it-fabriano|IT10|Fabriano|43.34|12.9|18|23230|3177315
pl-swiebodzice|PL72|Świebodzice|50.86|16.32|18|23228|3084084
it-san-sebastiano|IT09|San Sebastiano|45.65|10.26|18|23228|3167744
it-muggio|IT09|Muggiò|45.59|9.23|18|23193|3172479
it-biancavilla|IT15|Biancavilla|37.64|14.87|18|23188|2525560
pl-marki|PL78|Marki|52.32|21.1|18|23177|765191
it-chivasso|IT12|Chivasso|45.19|7.89|18|23017|3178745
it-carmagnola|IT12|Carmagnola|44.85|7.72|18|23012|3180496
it-enna|IT15|Enna|37.57|14.27|18|22998|2524819
it-termini-imerese|IT15|Termini Imerese|37.98|13.7|18|22957|2522960
it-volla|IT04|Volla|40.87|14.34|18|22911|6534268
it-quattromiglia|IT03|Quattromiglia|39.34|16.24|18|22889|2523664
it-dalmine|IT09|Dalmine|45.65|9.61|18|22881|3177650
pl-zambrow|PL81|Zambrów|52.99|22.24|18|22857|753895
pl-lubartow|PL75|Lubartów|51.46|22.61|18|22839|765927
pl-grajewo|PL81|Grajewo|53.65|22.46|18|22803|771506
it-tortona|IT12|Tortona|44.9|8.86|18|22743|3165370
it-seveso|IT09|Seveso|45.65|9.14|18|22733|3166574
it-vimercate|IT09|Vimercate|45.62|9.37|18|22727|3164083
it-meda|IT09|Meda|45.66|9.15|18|22665|3173671
it-desenzano-del-garda|IT09|Desenzano del Garda|45.47|10.54|18|22665|3177610
it-conversano|IT13|Conversano|40.97|17.11|18|22661|3178147
it-iglesias|IT14|Iglesias|39.31|8.54|18|22659|2524533
it-palma-di-montechiaro|IT15|Palma di Montechiaro|37.19|13.77|18|22654|2523908
pl-ostrow-mazowiecka|PL78|Ostrów Mazowiecka|52.8|21.9|18|22653|762850
it-mariano-comense|IT09|Mariano Comense|45.7|9.18|18|22643|3173949
it-fasano|IT13|Fasano|40.84|17.36|18|22593|3177171
pl-opoczno|PL74|Opoczno|51.38|20.28|18|22592|763111
it-magenta|IT09|Magenta|45.46|8.88|18|22566|3174295
it-valdagno|IT20|Valdagno|45.64|11.3|18|22555|3164954
pl-goleniow|PL87|Goleniów|53.56|14.83|18|22505|3098966
it-citta-di-castello|IT18|Città di Castello|43.47|12.24|18|22497|3178619
it-vignola|IT05|Vignola|44.48|11.01|18|22397|3164342
it-san-lazzaro-di-savena|IT05|San Lazzaro di Savena|44.47|11.41|18|22350|3168175
it-pomezia|IT07|Pomezia|41.67|12.5|18|22346|3170342
it-nova-milanese|IT09|Nova Milanese|45.59|9.2|18|22310|3172191
pl-luban|PL72|Lubań|51.12|15.29|18|22245|3093040
it-cardito|IT04|Cardito|40.95|14.3|18|22239|3180541
it-porto-sant-elpidio|IT10|Porto Sant'Elpidio|43.25|13.76|18|22233|3170072
pl-plonsk|PL78|Płońsk|52.62|20.38|18|22217|762021
pl-hajnowka|PL81|Hajnówka|52.74|23.58|18|22157|771158
it-floridia|IT15|Floridia|37.08|15.15|18|22089|2524734
it-san-cataldo|IT15|San Cataldo|37.48|13.99|18|22079|2523513
it-san-giovanni-la-punta|IT15|San Giovanni la Punta|37.58|15.09|18|22046|2523460
it-tivoli|IT07|Tivoli|41.96|12.8|18|22018|3165624
it-cecina|IT16|Cecina|43.31|10.52|18|22018|3179235
it-mogliano-veneto|IT20|Mogliano Veneto|45.56|12.24|18|21991|3173314
it-noicattaro|IT13|Noicattaro|41.03|16.99|18|21988|3172228
pl-laziska-gorne|PL83|Łaziska Górne|50.15|18.84|18|21983|3093785
pl-mragowo|PL85|Mrągowo|53.86|21.31|18|21965|764312
it-monreale|IT15|Monreale|38.08|13.29|18|21964|2524085
pl-andrychow|PL77|Andrychów|49.85|19.34|18|21954|3104115
it-fidenza|IT05|Fidenza|44.87|10.06|18|21952|3177029
pl-rydultowy|PL83|Rydułtowy|50.06|18.42|18|21887|3086531
it-castel-volturno|IT04|Castel Volturno|41.03|13.94|18|21881|3179443
it-mondovi|IT12|Mondovì|44.4|7.82|18|21880|3173162
it-orbassano|IT12|Orbassano|45.01|7.54|18|21813|3171986
pl-swiebodzin|PL76|Świebodzin|52.25|15.53|18|21757|3084062
pl-sroda-wielkopolska|PL86|Środa Wielkopolska|52.23|17.28|18|21757|3085045
pl-kamienna-gora|PL72|Kamienna Góra|50.78|16.03|18|21743|3096779
pl-leczna|PL75|Łęczna|51.3|22.88|18|21719|766583
it-poggibonsi|IT16|Poggibonsi|43.47|11.15|18|21692|3170504
it-carbonia|IT14|Carbonia|39.16|8.52|18|21664|2525362
it-porto-torres|IT14|Porto Torres|40.83|8.41|18|21653|3170069
it-legnago|IT20|Legnago|45.19|11.3|18|21646|3174922
pl-polkowice|PL72|Polkowice|51.5|16.07|18|21565|3088435
pl-rawicz|PL86|Rawicz|51.61|16.86|18|21380|3087307
it-lugo|IT05|Lugo|44.42|11.91|18|21273|3174494
pl-gryfino|PL87|Gryfino|53.25|14.49|18|21270|3098200
it-arzignano|IT20|Arzignano|45.52|11.33|18|21247|3182757
it-cassano-magnago|IT09|Cassano Magnago|45.67|8.83|18|21208|6534235
it-follonica|IT16|Follonica|42.93|10.76|18|21163|3176849
it-san-nicola-la-strada|IT04|San Nicola la Strada|41.05|14.33|18|21147|6534253
it-thiene|IT20|Thiene|45.71|11.48|18|21145|3165698
pl-dzialdowo|PL85|Działdowo|53.24|20.17|18|21127|772748
it-francavilla-al-mare|IT01|Francavilla al Mare|42.42|14.28|18|21095|3176605
it-sulmona|IT01|Sulmona|42.05|13.93|18|21086|3166034
it-cassino|IT07|Cassino|41.49|13.83|18|21074|3179781
it-tor-lupara|IT07|Tor Lupara|42|12.62|18|20843|6534284
it-montecchio-maggiore-alte-ceccato|IT20|Montecchio Maggiore-Alte Ceccato|45.5|11.41|18|20815|3172979
pl-gostyn|PL86|Gostyń|51.88|17.01|18|20771|3098625
pl-konskie|PL84|Końskie|51.19|20.41|18|20756|768218
it-colleferro|IT07|Colleferro|41.73|13|17|20736|3178398
it-sant-anastasia|IT04|Sant'Anastasia|40.87|14.4|17|20733|3167509
it-palo-del-colle|IT13|Palo del Colle|41.06|16.7|17|20692|3171562
it-senago|IT09|Senago|45.58|9.13|17|20620|3166753
pl-ozorkow|PL74|Ozorków|51.96|19.29|17|20608|3089582
it-casal-di-principe|IT04|Casal di Principe|41.01|14.13|17|20589|3180240
it-genzano-di-roma|IT07|Genzano di Roma|41.71|12.69|17|20582|3176203
pl-chelmno|PL73|Chełmno|53.35|18.43|17|20576|3101795
it-acquaviva-delle-fonti|IT13|Acquaviva delle Fonti|40.9|16.84|17|20536|3183494
it-pachino|IT15|Pachino|36.72|15.09|17|20493|2523938
it-giulianova|IT01|Giulianova|42.75|13.97|17|20490|3176053
it-cervia|IT05|Cervia|44.26|12.35|17|20487|3178998
it-sarzana|IT08|Sarzana|44.11|9.96|17|20435|3167104
it-borgomanero|IT12|Borgomanero|45.7|8.46|17|20430|3181790
it-castrovillari|IT03|Castrovillari|39.82|16.2|17|20334|2525070
pl-aleksandrow-lodzki|PL74|Aleksandrów Łódzki|51.82|19.3|17|20292|3104132
pl-tomaszow-lubelski|PL75|Tomaszów Lubelski|50.45|23.42|17|20261|756868
pl-strzelce-opolskie|PL79|Strzelce Opolskie|50.51|18.3|17|20241|3084415
it-marina-di-ardea-tor-san-lorenzo|IT07|Marina di Ardea-Tor San Lorenzo|41.55|12.54|17|20216|8394392
it-monserrato|IT14|Monserrato|39.26|9.14|17|20193|2524084
it-cornaredo|IT09|Cornaredo|45.5|9.03|17|20098|3178074
it-san-giovanni-lupatoto|IT20|San Giovanni Lupatoto|45.38|11.04|17|20038|3168236
it-frascati|IT07|Frascati|41.81|12.68|17|20036|3176589
it-trezzano-sul-naviglio|IT09|Trezzano sul Naviglio|45.42|9.06|17|20001|3165198
it-sambiase|IT03|Sambiase|38.97|16.28|17|20000|2523535
pl-pionki|PL78|Pionki|51.48|21.45|17|19966|762199
it-gaeta|IT07|Gaeta|41.21|13.57|17|19936|3176438
it-rosignano-solvay-castiglioncello|IT16|Rosignano Solvay-Castiglioncello|43.39|10.44|17|19786|3168930
pl-chodziez|PL86|Chodzież|53|16.92|17|19776|3101680
it-novate-milanese|IT09|Novate Milanese|45.53|9.14|17|19758|3172184
it-rosolini|IT15|Rosolini|36.82|14.95|17|19721|2523581
pl-bierun|PL83|Bieruń|50.09|19.09|17|19659|3103365
it-galatina|IT13|Galatina|40.17|18.17|17|19569|3176407
pl-naklo-nad-notecia|PL73|Nakło nad Notecią|53.14|17.6|17|19565|3091150
pl-krasnystaw|PL75|Krasnystaw|50.98|23.17|17|19532|767605
it-pontedera|IT16|Pontedera|43.66|10.63|17|19518|3170272
it-cormano|IT09|Cormano|45.55|9.16|17|19452|3178087
it-poggiomarino|IT04|Poggiomarino|40.8|14.54|17|19451|3170457
it-trecate|IT12|Trecate|45.43|8.74|17|19430|3165275
it-casarano|IT13|Casarano|40.01|18.16|17|19359|2525207
it-spoleto|IT18|Spoleto|42.74|12.74|17|19266|3166236
it-vibo-valentia|IT03|Vibo Valentia|38.68|16.1|17|19263|2522776
pl-kety|PL77|Kęty|49.88|19.22|17|19249|3096328
pl-wadowice|PL77|Wadowice|49.88|19.49|17|19238|3082722
pl-pisz|PL85|Pisz|53.63|21.81|17|19232|762120
it-sondrio|IT09|Sondrio|46.17|9.87|17|19208|3166397
it-giovinazzo|IT13|Giovinazzo|41.19|16.67|17|19186|3176072
it-gallipoli|IT13|Gallipoli|40.06|17.99|17|19176|3176366
it-misilmeri|IT15|Misilmeri|38.03|13.45|17|19171|2524126
it-arese|IT09|Arese|45.55|9.08|17|19138|3182886
it-marina-di-massa|IT16|Marina di Massa|44|10.11|17|19092|3173931
pl-sokolka|PL81|Sokółka|53.41|23.5|17|19079|758651
pl-pultusk|PL78|Pułtusk|52.7|21.08|17|19039|760917
it-villabate|IT15|Villabate|38.08|13.44|17|19031|2522767
pl-pyskowice|PL83|Pyskowice|50.4|18.63|17|19018|3087628
it-gorgonzola|IT09|Gorgonzola|45.53|9.41|17|18979|3175990
pl-gostynin|PL78|Gostynin|52.43|19.46|17|18976|3098619
it-cesenatico|IT05|Cesenatico|44.2|12.4|17|18925|3178956
it-cusano|IT09|Cusano|45.55|9.18|17|18904|3177664
it-pietrasanta|IT16|Pietrasanta|43.96|10.23|17|18897|3170778
pl-sierpc|PL78|Sierpc|52.86|19.67|17|18866|3085941
it-sant-antonio-abate|IT04|Sant'Antonio Abate|40.72|14.54|17|18859|3167393
pl-trzebinia|PL77|Trzebinia|50.16|19.47|17|18828|3083111
it-fossano|IT12|Fossano|44.55|7.72|17|18773|3176639
it-gioia-tauro|IT03|Gioia Tauro|38.43|15.9|17|18769|2524606
pl-bogatynia|PL72|Bogatynia|50.91|14.96|17|18688|3103096
it-montevarchi|IT16|Montevarchi|43.53|11.57|17|18682|3172718
it-monselice|IT20|Monselice|45.24|11.75|17|18682|3173124
pl-wieliczka|PL77|Wieliczka|49.99|20.06|17|18677|755889
pl-kozienice|PL78|Kozienice|51.58|21.55|17|18677|767814
pl-miedzyrzecz|PL76|Międzyrzecz|52.44|15.58|17|18669|3091969
it-casavatore|IT04|Casavatore|40.9|14.28|17|18663|6534267
pl-hrubieszow|PL75|Hrubieszów|50.81|23.89|17|18605|770966
pl-szamotuly|PL86|Szamotuły|52.61|16.58|17|18588|3083878
pl-lask|PL74|Łask|51.59|19.13|17|18577|3093902
it-ischia|IT04|Ischia|40.74|13.95|17|18564|3175458
it-palmi|IT03|Palmi|38.36|15.85|17|18556|2523902
it-castiglione-delle-stiviere|IT09|Castiglione delle Stiviere|45.39|10.49|17|18530|3179415
it-san-mauro-torinese|IT12|San Mauro Torinese|45.1|7.77|17|18521|3167978
it-ventimiglia|IT08|Ventimiglia|43.79|7.61|17|18442|3164582
pl-orzesze|PL83|Orzesze|50.16|18.78|17|18438|3089965
it-noto|IT15|Noto|36.89|15.07|17|18421|2523998
pl-sulejowek|PL78|Sulejówek|52.25|21.27|17|18414|757809
it-bronte|IT15|Bronte|37.79|14.83|17|18397|2525498
pl-zlotow|PL86|Złotów|53.36|17.04|17|18395|3080071
it-casamassima|IT13|Casamassima|40.96|16.92|17|18380|3180133
pl-braniewo|PL85|Braniewo|54.38|19.82|17|18356|3102677
pl-krapkowice|PL79|Krapkowice|50.48|17.97|17|18275|3094788
pl-lancut|PL80|Łańcut|50.07|22.23|17|18266|766810
pl-sokolow-podlaski|PL78|Sokołów Podlaski|52.41|22.25|17|18241|758626
it-abano-terme|IT20|Abano Terme|45.36|11.79|17|18224|3183587
it-ischia-porto|IT04|Ischia Porto|40.74|13.95|17|18192|3175453
it-sestu|IT14|Sestu|39.3|9.09|17|18191|2523136
it-cento|IT05|Cento|44.73|11.29|17|18191|3179162
it-pozzallo|IT15|Pozzallo|36.73|14.85|17|18166|2523693
it-grottaferrata|IT07|Grottaferrata|41.79|12.67|17|18144|3175775
pl-reda|PL82|Reda|54.61|18.35|17|18116|3087281
it-fermo|IT10|Fermo|43.16|13.72|17|18109|3177099
pl-kostrzyn-nad-odra|PL76|Kostrzyn nad Odrą|52.59|14.65|17|18099|3095057
pl-sulechow|PL76|Sulechów|52.08|15.63|17|18055|3084241
it-melzo|IT09|Melzo|45.5|9.42|17|18031|3173599
it-palazzolo-sull-oglio|IT09|Palazzolo sull'Oglio|45.6|9.89|17|17973|3171586
it-montecatini-terme|IT16|Montecatini-Terme|43.88|10.77|17|17954|3172996
pl-oborniki|PL86|Oborniki|52.65|16.81|17|17915|3090403
pl-jozefow|PL78|Józefów|52.14|21.24|17|17910|769981
it-grumo-nevano|IT04|Grumo Nevano|40.94|14.26|17|17879|3175743
pl-libiaz|PL77|Libiąż|50.1|19.32|17|17834|3093457
it-bastia-umbra|IT18|Bastia umbra|43.06|12.55|17|17831|3182289
it-acqui-terme|IT12|Acqui Terme|44.68|8.47|17|17828|3183490
it-cercola|IT04|Cercola|40.86|14.36|17|17821|3179109
it-domodossola|IT12|Domodossola|46.12|8.29|17|17778|3177532
pl-deblin|PL75|Dęblin|51.56|21.85|17|17775|773357
pl-rawa-mazowiecka|PL74|Rawa Mazowiecka|51.76|20.25|17|17770|760584
it-piazza-armerina|IT15|Piazza Armerina|37.38|14.37|17|17736|2523796
pl-myslenice|PL77|Myślenice|49.83|19.94|17|17686|3091256
it-rutigliano|IT13|Rutigliano|41.01|17.01|17|17674|3168775
it-ribera|IT15|Ribera|37.5|13.27|17|17664|2523619
pl-kobylka|PL78|Kobyłka|52.34|21.2|17|17659|768905
pl-pleszew|PL86|Pleszew|51.9|17.79|17|17640|3088848
it-bellaria-igea-marina|IT05|Bellaria-Igea Marina|44.14|12.47|17|17635|8224092
it-san-vito-dei-normanni|IT13|San Vito dei Normanni|40.66|17.71|17|17617|3167184
it-aci-castello|IT15|Aci Castello|37.56|15.15|17|17588|2525792
pl-slubice|PL76|Słubice|52.35|14.56|17|17567|3085495
it-romano-di-lombardia|IT09|Romano di Lombardia|45.52|9.75|17|17549|3169056
pl-zielonka|PL78|Zielonka|52.3|21.16|17|17518|753276
it-montemurlo|IT16|Montemurlo|43.93|11.04|17|17502|3172828
it-ariccia|IT07|Ariccia|41.72|12.67|17|17487|3182851
pl-radlin|PL83|Radlin|50.05|18.48|17|17479|3087529
it-portogruaro|IT20|Portogruaro|45.78|12.84|17|17468|3170086
it-cirie|IT12|Ciriè|45.23|7.6|16|17439|3178650
pl-konstantynow-lodzki|PL74|Konstantynów Łódzki|51.75|19.33|16|17415|3095277
it-mirandola|IT05|Mirandola|44.89|11.07|16|17380|3173370
it-san-giovanni-in-fiore|IT03|San Giovanni in Fiore|39.25|16.7|16|17358|2523461
it-san-bonifacio|IT20|San Bonifacio|45.4|11.27|16|17347|3168514
it-agropoli|IT04|Agropoli|40.35|14.99|16|17335|3183412
it-paolo-vi|IT13|Paolo VI|40.52|17.27|16|17330|8948709
it-castelfranco-emilia|IT05|Castelfranco Emilia|44.59|11.05|16|17315|3179686
it-valenza|IT12|Valenza|45.01|8.64|16|17305|3164920
it-fornacelle|IT16|Fornacelle|43.92|11.04|16|17278|3176722
it-cassano-d-adda|IT09|Cassano d'Adda|45.53|9.52|16|17267|3179795
it-torvaianica|IT07|Torvaianica|41.62|12.46|16|17235|6620312
pl-radzionkow|PL83|Radzionków|50.4|18.9|16|17167|3087418
pl-miedzyrzec-podlaski|PL75|Międzyrzec Podlaski|51.99|22.78|16|17158|764862
it-tradate|IT09|Tradate|45.71|8.91|16|17154|3165340
it-terzigno|IT04|Terzigno|40.8|14.49|16|17138|3165737
it-san-salvo|IT01|San Salvo|42.04|14.73|16|17123|3167751
it-albenga|IT08|Albenga|44.05|8.22|16|17103|3183343
pl-busko-zdroj|PL84|Busko-Zdrój|50.47|20.72|16|17095|774747
it-ardea|IT07|Ardea|41.61|12.54|16|17078|3182897
it-trentola-ducenta|IT04|Trentola-Ducenta|40.98|14.17|16|17056|3165240
it-mentana|IT07|Mentana|42.04|12.64|16|17047|3173582
it-nerviano|IT09|Nerviano|45.55|8.98|16|17030|3172297
pl-strzegom|PL72|Strzegom|50.96|16.35|16|17004|3084440
it-sestri-levante|IT08|Sestri Levante|44.27|9.4|16|16963|3166595
it-este|IT20|Este|45.22|11.66|16|16963|3177337
it-torremaggiore|IT13|Torremaggiore|41.69|15.29|16|16955|3165435
it-isernia|IT11|Isernia|41.6|14.23|16|16945|3175445
pl-trzcianka|PL86|Trzcianka|53.04|16.46|16|16914|3083185
it-piossasco|IT12|Piossasco|44.99|7.46|16|16904|3170659
it-san-miniato|IT16|San Miniato|43.68|10.85|16|16900|3167953
pl-brzesko|PL77|Brzesko|49.97|20.61|16|16866|775183
it-savigliano|IT12|Savigliano|44.65|7.66|16|16800|3167034
pl-jedrzejow|PL84|Jędrzejów|50.64|20.3|16|16792|770157
it-adelfia|IT13|Adelfia|41|16.87|16|16756|3183472
pl-boguszow-gorce|PL72|Boguszów-Gorce|50.76|16.2|16|16726|3103034
pl-bytow|PL82|Bytów|54.17|17.49|16|16724|3101943
pl-gryfice|PL87|Gryfice|53.92|15.2|16|16720|3098201
pl-przasnysz|PL78|Przasnysz|53.02|20.88|16|16718|761218
it-melegnano|IT09|Melegnano|45.36|9.32|16|16707|3173631
pl-nowogard|PL87|Nowogard|53.67|15.12|16|16703|3090558
it-arcore|IT09|Arcore|45.63|9.32|16|16690|3182904
it-orta-nova|IT13|Orta Nova|41.33|15.71|16|16677|3171900
it-scordia|IT15|Scordia|37.3|14.84|16|16645|2523180
pl-gubin|PL76|Gubin|51.95|14.73|16|16629|3098130
it-sacile|IT06|Sacile|45.95|12.5|16|16626|3168730
it-colle-di-val-d-elsa|IT16|Colle di Val d'Elsa|43.42|11.13|16|16625|3178402
pl-zlotoryja|PL72|Złotoryja|51.13|15.92|16|16612|3080074
it-osimo|IT10|Osimo|43.49|13.48|16|16610|3171848
it-alpignano|IT12|Alpignano|45.09|7.52|16|16598|3183187
pl-rypin|PL73|Rypin|53.07|19.41|16|16589|3086511
it-porto-empedocle|IT15|Porto Empedocle|37.29|13.52|16|16574|2523705
it-suzzara|IT09|Suzzara|44.99|10.74|16|16571|3166006
it-san-felice-a-cancello|IT04|San Felice A Cancello|41.02|14.49|16|16571|6534252
pl-konstancin-jeziorna|PL78|Konstancin-Jeziorna|52.09|21.12|16|16548|768216
it-bareggio|IT09|Bareggio|45.48|9|16|16546|3182361
it-bovisio-masciago|IT09|Bovisio-Masciago|45.61|9.15|16|16542|3181641
pl-lidzbark-warminski|PL85|Lidzbark Warmiński|54.13|20.58|16|16540|766307
it-roseto-degli-abruzzi|IT01|Roseto degli Abruzzi|42.67|14.01|16|16538|3168936
it-saluzzo|IT12|Saluzzo|44.65|7.49|16|16537|3168609
it-ceglie-messapica|IT13|Ceglie Messapica|40.65|17.52|16|16536|3179218
it-tolentino|IT10|Tolentino|43.21|13.29|16|16504|3165595
it-albignasego|IT20|Albignasego|45.35|11.87|16|16477|3183319
pl-lapy|PL81|Łapy|52.99|22.88|16|16434|766783
it-erba|IT09|Erba|45.81|9.23|16|16431|3177372
it-caronno-pertusella|IT09|Caronno Pertusella|45.6|9.05|16|16377|6534234
pl-namyslow|PL79|Namysłów|51.08|17.72|16|16376|3091141
it-ghedi|IT09|Ghedi|45.4|10.28|16|16351|3176177
pl-zabkowice-slaskie|PL72|Ząbkowice Śląskie|50.59|16.81|16|16321|3081046
it-belpasso|IT15|Belpasso|37.59|14.98|16|16319|2525571
pl-ledziny|PL83|Lędziny|50.14|19.13|16|16305|3093708
it-fiorano|IT05|Fiorano|44.54|10.81|16|16278|3176970
pl-ustka|PL82|Ustka|54.58|16.86|16|16250|3082756
it-minturno|IT07|Minturno|41.26|13.75|16|16236|3173391
it-palagonia|IT15|Palagonia|37.33|14.74|16|16227|2523927
it-cattolica|IT05|Cattolica|43.96|12.74|16|16189|3179347
it-vimodrone|IT09|Vimodrone|45.51|9.29|16|16183|3164080
it-ginosa|IT13|Ginosa|40.58|16.76|16|16151|3176097
pl-staszow|PL84|Staszów|50.56|21.17|16|16137|758252
it-scicli|IT15|Scicli|36.79|14.7|16|16109|2523192
it-valenzano|IT13|Valenzano|41.04|16.88|16|16101|3164919
pl-swidwin|PL87|Świdwin|53.77|15.78|16|16076|3084085
pl-radzyn-podlaski|PL75|Radzyń Podlaski|51.78|22.62|16|16071|760680
it-sezze|IT07|Sezze|41.5|13.06|16|16071|3166571
it-castel-maggiore|IT05|Castel Maggiore|44.58|11.36|16|16068|3179560
it-san-giovanni-valdarno|IT16|San Giovanni Valdarno|43.57|11.53|16|16002|3168231
it-forio|IT04|Forio|40.74|13.86|16|15969|3176748
it-zola-predosa|IT05|Zola Predosa|44.49|11.22|16|15965|3163853
it-cordenons|IT06|Cordenons|45.98|12.7|16|15962|3178112
pl-olecko|PL85|Olecko|54.03|22.51|16|15923|763291
pl-garwolin|PL78|Garwolin|51.9|21.61|16|15912|772339
it-sava|IT13|Sava|40.4|17.55|16|15898|3167044
it-villafranca-di-verona|IT20|Villafranca di Verona|45.35|10.84|16|15895|3164241
it-cerveteri|IT07|Cerveteri|41.99|12.09|16|15883|3178999
it-bressanone|IT17|Bressanone|46.72|11.66|16|15868|3181550
it-sannicandro-garganico|IT13|Sannicandro Garganico|41.84|15.57|16|15815|3167940
pl-przeworsk|PL80|Przeworsk|50.06|22.49|16|15805|761131
it-sinnai|IT14|Sinnai|39.3|9.2|16|15791|2523087
pl-milanowek|PL78|Milanówek|52.12|20.67|16|15784|764749
it-san-giovanni-in-persiceto|IT05|San Giovanni in Persiceto|44.64|11.18|16|15783|3168239
it-oderzo|IT20|Oderzo|45.78|12.49|16|15764|3172116
it-salsomaggiore-terme|IT05|Salsomaggiore Terme|44.82|9.99|16|15754|3168627
pl-choszczno|PL87|Choszczno|53.17|15.42|16|15733|3101613
it-lido|IT20|Lido|45.41|12.37|16|15719|3174748
it-galliate|IT12|Galliate|45.48|8.7|16|15699|3176379
it-siderno|IT03|Siderno|38.27|16.3|16|15651|2523113
pl-ustron|PL83|Ustroń|49.72|18.8|16|15637|3082751
pl-nisko|PL80|Nisko|50.52|22.14|16|15573|763829
it-correggio|IT05|Correggio|44.77|10.78|16|15571|3178019
it-porto-san-giorgio|IT10|Porto San Giorgio|43.18|13.79|16|15558|3170073
it-chiari|IT09|Chiari|45.54|9.93|16|15541|3178850
pl-leczyca|PL74|Łęczyca|52.06|19.2|16|15528|3093726
it-frattaminore|IT04|Frattaminore|40.96|14.27|16|15487|3176560
it-malnate|IT09|Malnate|45.79|8.88|16|15466|3174141
it-capua|IT04|Kapua;Capua;Capua|41.11|14.21|16|15438|3180601
pl-siemiatycze|PL81|Siemiatycze|52.43|22.86|16|15421|759320
it-carate-brianza|IT09|Carate Brianza|45.68|9.24|16|15404|3180581
pl-chelmza|PL73|Chełmża|53.18|18.6|16|15403|3101787
it-palagiano|IT13|Palagiano|40.58|17.04|16|15388|3171664
it-noci|IT13|Noci|40.79|17.13|16|15383|3172240
pl-jelcz-laskowice|PL72|Jelcz-Laskowice|51.02|17.32|16|15340|7303641
pl-lomianki|PL78|Łomianki|52.33|20.89|16|15315|766042
pl-ropczyce|PL80|Ropczyce|50.05|21.61|16|15279|760343
it-lancenigo-villorba|IT20|Lancenigo-Villorba|45.71|12.26|16|15265|3164090
it-brusciano|IT04|Brusciano|40.92|14.42|16|15238|3181471
pl-nowy-tomysl|PL86|Nowy Tomyśl|52.32|16.13|16|15179|3090452
it-bussolengo|IT20|Bussolengo|45.47|10.85|16|15170|3181359
it-mirano|IT20|Mirano|45.49|12.11|16|15139|3173369
it-corigliano-scalo|IT03|Corigliano Scalo|39.63|16.51|16|15136|9003711
pl-solec-kujawski|PL73|Solec Kujawski|53.08|18.23|16|15125|3085172
pl-glucholazy|PL79|Głuchołazy|50.32|17.38|16|15120|3099169
it-villanova|IT07|Villanova|41.96|12.76|16|15117|8378910
pl-glowno|PL74|Głowno|51.96|19.72|16|15103|3099180
it-rocca-di-papa|IT07|Rocca di Papa|41.77|12.7|16|15036|3169181
it-montichiari|IT09|Montichiari|45.41|10.4|16|15030|3172681
pl-kartuzy|PL82|Kartuzy|54.33|18.2|16|15002|3096525
pl-cieplice-slaskie-zdroj|PL72|Cieplice Śląskie Zdrój|50.87|15.68|16|15000|3101367
pl-lubsko|PL76|Lubsko|51.78|14.97|16|14994|3092813
it-settimo-milanese|IT09|Settimo Milanese|45.48|9.06|16|14946|6534240
it-darfo-boario-terme|IT09|Darfo Boario Terme|45.89|10.19|16|14932|3181971
it-palestrina|IT07|Palestrina|41.83|12.88|16|14925|3171606
it-concorezzo|IT09|Concorezzo|45.59|9.33|16|14910|3178201
it-carlentini|IT15|Carlentini|37.28|15.01|16|14900|2525349
it-castelfidardo|IT10|Castelfidardo|43.46|13.55|16|14892|3179697
pl-wladyslawowo|PL82|Władysławowo|54.79|18.4|16|14889|3081752
pl-grojec|PL78|Grójec|51.86|20.87|16|14880|771384
it-omegna|IT12|Omegna|45.88|8.41|16|14868|3172023
it-somma-lombardo|IT09|Somma Lombardo|45.68|8.71|16|14851|3166409
it-ciro-marina|IT03|Cirò Marina|39.37|17.12|16|14840|2524979
pl-lipno|PL73|Lipno|52.84|19.18|16|14821|3093268
pl-kepno|PL86|Kępno|51.28|17.99|16|14813|3096338
pl-skoczow|PL83|Skoczów|49.8|18.79|16|14810|3085786
it-ceccano|IT07|Ceccano|41.57|13.33|16|14805|3179243
it-breo|IT12|Breo|44.4|7.82|16|14772|8948728
pl-czluchow|PL82|Człuchów|53.67|17.36|16|14759|3100933
pl-morag|PL85|Morąg|53.92|19.93|16|14745|3091462
it-riva-del-garda|IT17|Riva del Garda|45.89|10.84|16|14727|3169272
it-sorrento|IT04|Sorrento|40.63|14.38|16|14724|3166350
pl-nidzica|PL85|Nidzica|53.36|20.43|16|14720|764039
it-savignano-sul-rubicone|IT05|Savignano sul Rubicone|44.09|12.4|16|14715|3167030
it-oria|IT13|Oria|40.5|17.64|16|14715|3171961
pl-limanowa|PL77|Limanowa|49.71|20.42|16|14714|766301
it-latiano|IT13|Latiano|40.55|17.72|15|14662|3175061
it-viadana|IT09|Viadana|44.94|10.52|15|14654|3164440
it-san-giorgio-ionico|IT13|San Giorgio Ionico|40.46|17.38|15|14618|3168295
it-codogno|IT09|Codogno|45.16|9.7|15|14583|3178499
it-grottammare|IT10|Grottammare|42.98|13.87|15|14572|3175771
it-agliana|IT16|Agliana|43.9|11.01|15|14561|3183441
it-gussago|IT09|Gussago|45.58|10.16|15|14502|3175670
it-agrate-brianza|IT09|Agrate Brianza|45.57|9.35|15|14493|3183417
it-castellana|IT13|Castellana|40.89|17.17|15|14485|3179656
it-squinzano|IT13|Squinzano|40.44|18.04|15|14482|3166224
it-fucecchio|IT16|Fucecchio|43.73|10.8|15|14479|3176504
pl-slupca|PL86|Słupca|52.29|17.87|15|14476|3085481
pl-wschowa|PL76|Wschowa|51.81|16.32|15|14458|3081300
pl-ostrzeszow|PL86|Ostrzeszów|51.43|17.93|15|14446|3089670
it-taglio|IT20|Taglio|45.02|12.21|15|14441|3165986
it-cittadella|IT20|Cittadella|45.65|11.78|15|14421|3178622
pl-darlowo|PL87|Darłowo|54.42|16.41|15|14398|3100637
it-maglie|IT13|Maglie|40.12|18.3|15|14397|3174254
pl-barlinek|PL87|Barlinek|52.99|15.22|15|14385|3103824
it-gubbio|IT18|Gubbio|43.35|12.57|15|14378|3175687
it-volpiano|IT12|Volpiano|45.2|7.78|15|14371|3163974
it-recanati|IT10|Recanati|43.4|13.55|15|14337|3169540
it-castellaneta|IT13|Castellaneta|40.63|16.93|15|14333|3179655
it-castellanza|IT09|Castellanza|45.61|8.9|15|14223|3179650
pl-chojnow|PL72|Chojnów|51.27|15.94|15|14209|3101660
it-samarate|IT09|Samarate|45.62|8.79|15|14172|3168599
it-galatone|IT13|Galatone|40.15|18.07|15|14153|3176406
it-trepuzzi|IT13|Trepuzzi|40.41|18.08|15|14141|3165233
it-cardano-al-campo|IT09|Cardano al Campo|45.65|8.77|15|14124|6534233
it-anguillara-sabazia|IT07|Anguillara Sabazia|42.08|12.28|15|14121|3183061
it-lusciano|IT04|Lusciano|40.97|14.19|15|14107|6534277
it-santa-maria-a-vico|IT04|Santa Maria A Vico|41.03|14.47|15|14095|3167562
it-carovigno|IT13|Carovigno|40.71|17.66|15|14043|3180462
it-bovolone|IT20|Bovolone|45.26|11.12|15|14036|3181637
it-santa-marinella|IT07|Santa Marinella|42.03|11.85|15|14034|3167520
pl-pszow|PL83|Pszów|50.04|18.39|15|14028|3087701
pl-znin|PL73|Żnin|52.85|17.72|15|14008|3080047
it-rivazzurra|IT05|Rivazzurra|44.04|12.61|15|14000|3215209
it-mortara|IT09|Mortara|45.25|8.73|15|13986|3172557
it-veglie|IT13|Veglie|40.33|17.96|15|13970|3164646
pl-lezajsk|PL80|Leżajsk|50.26|22.42|15|13958|766332
it-capurso|IT13|Capurso|41.05|16.92|15|13958|3180600
it-cossato|IT12|Cossato|45.57|8.18|15|13931|3177924
pl-wabrzezno|PL73|Wąbrzeźno|53.28|18.95|15|13911|3082734
it-rescaldina|IT09|Rescaldina|45.62|8.95|15|13911|3169481
it-trinitapoli|IT13|Trinitapoli|41.36|16.09|15|13885|3165166
it-laterza|IT13|Laterza|40.63|16.8|15|13879|3175064
it-statte|IT13|Statte|40.53|17.2|15|13867|3166189
pl-grodzisk-wielkopolski|PL86|Grodzisk Wielkopolski|52.23|16.37|15|13826|3098288
pl-debno|PL87|Dębno|52.74|14.7|15|13804|3100545
it-corbetta|IT09|Corbetta|45.47|8.92|15|13801|3178125
it-vigonza|IT20|Vigonza|45.43|11.97|15|13798|3164318
it-calolziocorte|IT09|Calolziocorte|45.8|9.44|15|13794|3181176
it-leonforte|IT15|Leonforte|37.64|14.4|15|13781|2524404
pl-goldap|PL85|Gołdap|54.31|22.3|15|13769|771953
it-bettola-zeloforomagno|IT09|Bettola-Zeloforomagno|45.43|9.31|15|13761|3171155
it-villa-san-giovanni|IT03|Villa San Giovanni|38.22|15.64|15|13747|2522730
it-san-ferdinando-di-puglia|IT13|San Ferdinando di Puglia|41.3|16.07|15|13734|3168388
it-ispica|IT15|Ispica|36.79|14.91|15|13725|2524493
it-tricase|IT13|Tricase|39.93|18.35|15|13702|2522857
pl-glubczyce|PL79|Głubczyce|50.2|17.83|15|13697|3099174
pl-wolsztyn|PL86|Wolsztyn|52.12|16.12|15|13689|3081419
pl-tuchola|PL73|Tuchola|53.59|17.86|15|13686|3083043
it-ponsacco|IT16|Ponsacco|43.62|10.63|15|13683|3170321
it-san-pietro-vernotico|IT13|San Pietro Vernotico|40.49|18|15|13667|3167811
it-tremestieri-etneo|IT15|Tremestieri Etneo|37.56|15.08|15|13657|6534257
it-casagiove|IT04|Casagiove|41.07|14.31|15|13654|6534262
it-leini|IT12|Leini|45.18|7.71|15|13644|3174911
it-porto-viro|IT20|Porto Viro|45.03|12.22|15|13644|6534283
it-leverano|IT13|Leverano|40.29|18|15|13643|3174789
it-feltre|IT20|Feltre|46.02|11.9|15|13643|3177120
it-sant-antonio|IT09|Sant'Antonio|45.2|10.79|15|13596|3167409
it-cesate|IT09|Cesate|45.6|9.08|15|13531|6534281
it-piazza|IT09|Piazza|45.59|10.16|15|13507|3170899
it-chiaravalle|IT10|Chiaravalle|43.6|13.33|15|13465|3178855
it-ospitaletto|IT09|Ospitaletto|45.55|10.08|15|13450|3171819
it-rosa|IT06|Rosa|45.93|12.87|15|13443|3168969
it-villasanta|IT09|Villasanta|45.61|9.31|15|13424|3164138
it-carugate|IT09|Carugate|45.55|9.34|15|13421|3180389
it-san-cipriano-d-aversa|IT04|San Cipriano d'Aversa|41|14.13|15|13416|6534251
pl-slawno|PL87|Sławno|54.36|16.68|15|13415|3085610
it-solaro|IT09|Solaro|44.88|9.17|15|13409|3166449
pl-zdzieszowice|PL79|Zdzieszowice|50.42|18.12|15|13401|3080389
it-barrafranca|IT15|Barrafranca|37.38|14.2|15|13397|2525593
it-san-marco-in-lamis|IT13|San Marco in Lamis|41.71|15.64|15|13388|3168075
it-busto-garolfo|IT09|Busto Garolfo|45.55|8.88|15|13364|3181354
it-polignano-a-mare|IT13|Polignano a Mare|40.99|17.22|15|13356|3170382
pl-koluszki|PL74|Koluszki|51.74|19.82|15|13343|3095413
it-caravaggio|IT09|Caravaggio|45.5|9.64|15|13340|3180580
pl-zlocieniec|PL87|Złocieniec|53.53|16.01|15|13337|3080102
it-san-leone-mose|IT15|San Leone Mosè|37.26|13.58|15|13332|2523441
it-ortona|IT01|Ortona|42.35|14.4|15|13327|3171886
it-sarezzo|IT09|Sarezzo|45.66|10.2|15|13295|3167128
it-piove-di-sacco-piovega|IT20|Piove di Sacco-Piovega|45.3|12.04|15|13287|3170657
it-figline-valdarno|IT16|Figline Valdarno|43.62|11.47|15|13287|3177009
it-albino|IT09|Albino|45.76|9.8|15|13263|3183316
it-monteroni-di-lecce|IT13|Monteroni di Lecce|40.32|18.09|15|13246|3172774
it-pianezza|IT12|Pianezza|45.1|7.55|15|13242|3170978
it-malo|IT20|Malo|45.66|11.42|15|13218|3174139
it-fiorenzuola-d-arda|IT05|Fiorenzuola d'Arda|44.92|9.91|15|13207|3176964
it-apricena|IT13|Apricena|41.79|15.44|15|13195|3182958
pl-klobuck|PL83|Kłobuck|50.9|18.94|15|13190|3096090
it-casandrino|IT04|Casandrino|40.93|14.25|15|13179|3180110
it-mottola|IT13|Mottola|40.64|17.03|15|13146|3172499
pl-wlodawa|PL75|Włodawa|51.55|23.55|15|13142|755474
it-saviano|IT04|Saviano|40.91|14.5|15|13110|3167035
it-lavello|IT02|Lavello|41.05|15.79|15|13086|3175009
it-castellammare-del-golfo|IT15|Castellammare del Golfo|38.03|12.88|15|13085|2525095
it-melfi|IT02|Melfi|41|15.66|15|13079|3173615
pl-rabka-zdroj|PL77|Rabka-Zdrój|49.61|19.97|15|13071|3087601
it-merate|IT09|Merate|45.69|9.42|15|13024|3173576
it-valmontone|IT07|Valmontone|41.77|12.92|15|13001|3164778
it-pellaro|IT03|Pellaro|38.02|15.65|15|13000|2523845
it-porcia|IT06|Porcia|45.96|12.62|15|12987|3170154
it-adria|IT20|Adria|45.05|12.06|15|12986|3183466
it-certaldo|IT16|Certaldo|43.55|11.04|15|12981|3179024
it-monte-di-procida|IT04|Monte di Procida|40.8|14.05|15|12975|3172946
it-arona|IT12|Arona|45.76|8.56|15|12970|3182812
pl-golub-dobrzyn|PL73|Golub-Dobrzyń|53.11|19.05|15|12937|3098925
it-monsummano-terme|IT16|Monsummano Terme|43.87|10.81|15|12935|3173122
pl-pyrzyce|PL87|Pyrzyce|53.15|14.89|15|12893|3087630
it-lariano|IT07|Lariano|41.72|12.83|15|12893|3175106
it-cerea|IT20|Cerea|45.19|11.22|15|12869|3179106
it-grammichele|IT15|Grammichele|37.21|14.63|15|12844|2524583
it-rosarno|IT03|Rosarno|38.49|15.98|15|12838|2523585
it-travagliato|IT09|Travagliato|45.52|10.08|15|12828|3165301
it-vico-equense|IT04|Vico Equense|40.66|14.43|15|12820|3164407
it-codroipo|IT06|Codroipo|45.96|12.98|15|12811|3178496
pl-szprotawa|PL76|Szprotawa|51.57|15.54|15|12786|3083632
it-rezzato|IT09|Rezzato|45.51|10.32|15|12779|3169452
it-villacidro|IT14|Villacidro|39.46|8.74|15|12768|2522766
it-taggia|IT08|Taggia|43.85|7.85|15|12762|3165993
it-varedo|IT09|Varedo|45.6|9.16|15|12750|3164702
it-alzano-lombardo|IT09|Alzano Lombardo|45.74|9.73|15|12750|3183135
it-tempio-pausania|IT14|Tempio Pausania|40.9|9.1|15|12706|3165828
it-romano-d-ezzelino|IT20|Romano d'Ezzelino|45.78|11.77|15|12700|6534222
pl-brzeg-dolny|PL72|Brzeg Dolny|51.27|16.71|15|12689|3102456
it-palma-campania|IT04|Palma Campania|40.87|14.55|15|12689|3171576
it-casalpusterlengo|IT09|Casalpusterlengo|45.18|9.65|15|12674|3180168
it-rionero-in-vulture|IT02|Rionero in Vulture|40.92|15.67|15|12670|3169326
pl-gora|PL72|Góra|51.67|16.53|15|12668|3098898
it-castelfiorentino|IT16|Castelfiorentino|43.61|10.97|15|12656|3179696
it-oleggio|IT12|Oleggio|45.6|8.64|15|12655|3172079
it-paola|IT03|Paola|39.36|16.04|15|12649|2523888
it-dueville|IT20|Dueville|45.64|11.55|15|12649|3177456
it-cicciano|IT04|Cicciano|40.96|14.53|15|12639|3178726
it-francofonte|IT15|Francofonte|37.22|14.87|15|12635|2524704
it-calenzano|IT16|Calenzano|43.85|11.17|15|12623|3181199
it-grumo-appula|IT13|Grumo Appula|41.01|16.71|15|12618|3175746
it-signa|IT16|Signa|43.79|11.1|15|12602|3166540
it-san-vito-al-tagliamento|IT06|San Vito al Tagliamento|45.92|12.86|15|12599|3167186
pl-lubaczow|PL80|Lubaczów|50.16|23.12|15|12595|765932
it-marcon-gaggio-colmello|IT20|Marcon-Gaggio-Colmello|45.56|12.3|15|12565|3173985
it-san-marcellino|IT04|San Marcellino|40.99|14.18|15|12558|6534265
it-silvi|IT01|Silvi|42.55|14.12|15|12551|3166520
it-rosa-20|IT20|Rosà|45.7|11.76|15|12548|3168970
it-ferentino|IT07|Ferentino|41.69|13.26|15|12539|3177102
pl-wegrow|PL78|Węgrów|52.4|22.02|15|12512|756046
it-monte-sant-angelo|IT13|Monte Sant'Angelo|41.71|15.96|15|12482|3172747
pl-mogilno|PL73|Mogilno|52.66|17.96|15|12465|3091523
it-bracciano|IT07|Bracciano|42.1|12.17|15|12459|3181628
it-progresso|IT05|Progresso|44.57|11.36|15|12441|8948729
pl-wolin|PL87|Wolin|53.84|14.61|15|12438|3081471
it-crispiano|IT13|Crispiano|40.6|17.23|15|12429|3177808
pl-strzelin|PL72|Strzelin|50.78|17.06|15|12394|3084404
it-baronissi|IT04|Baronissi|40.75|14.77|15|12383|3182337
it-sansepolcro|IT16|Sansepolcro|43.57|12.14|15|12364|3167736
it-canegrate|IT09|Canegrate|45.57|8.93|14|12322|3180852
it-cassano-delle-murge|IT13|Cassano delle Murge|40.89|16.77|14|12321|3179794
it-azzano-decimo|IT06|Azzano Decimo|45.91|12.66|14|12320|3182608
pl-mosina|PL86|Mosina|52.25|16.85|14|12318|3091407
it-piano-di-sorrento|IT04|Piano di Sorrento|40.63|14.42|14|12317|3170943
it-stezzano|IT09|Stezzano|45.65|9.65|14|12316|3166151
pl-brwinow|PL78|Brwinów|52.14|20.72|14|12315|775224
pl-aleksandrow-kujawski|PL73|Aleksandrów Kujawski|52.88|18.69|14|12290|3104133
pl-brzeziny|PL74|Brzeziny|51.8|19.75|14|12289|3102390
it-brunico|IT17|Brunico|46.8|11.93|14|12282|3181480
pl-wolow|PL72|Wołów|51.34|16.64|14|12276|3081430
it-cervignano-del-friuli|IT06|Cervignano del Friuli|45.82|13.34|14|12275|3178992
pl-krynica-zdroj|PL77|Krynica-Zdrój|49.42|20.96|14|12270|767374
pl-paslek|PL85|Pasłęk|54.06|19.66|14|12267|3089392
it-crispano|IT04|Crispano|40.95|14.29|14|12249|6534254
it-rovato|IT09|Rovato|45.56|10|14|12239|3168874
it-manerbio|IT09|Manerbio|45.35|10.14|14|12228|3174093
it-olgiate-olona|IT09|Olgiate Olona|45.64|8.88|14|12215|3172065
pl-trzebnica|PL72|Trzebnica|51.31|17.06|14|12212|3083103
pl-blonie|PL78|Błonie|52.2|20.62|14|12195|775820
it-ponte-san-nicolo|IT20|Ponte San Nicolò|45.37|11.92|14|12180|3170220
pl-krosno-odrzanskie|PL76|Krosno Odrzańskie|52.05|15.1|14|12178|3094633
it-teverola|IT04|Teverola|41|14.21|14|12175|6534266
pl-milicz|PL72|Milicz|51.53|17.27|14|12169|3091788
it-monte-argentario|IT16|Monte Argentario|42.43|11.12|14|12147|6534227
it-luino|IT09|Luino|46|8.75|14|12146|3174483
pl-szydlowiec|PL78|Szydłowiec|51.23|20.86|14|12128|757178
it-lonigo|IT20|Lonigo|45.39|11.38|14|12110|3174587
it-solaro-09|IT09|Solaro|45.61|9.08|14|12105|3166448
pl-mysliborz|PL87|Myślibórz|52.92|14.87|14|12092|3091253
it-pedara|IT15|Pedara|37.62|15.06|14|12089|2523850
it-arco|IT17|Arco|45.92|10.89|14|12072|3182910
it-ravanusa|IT15|Ravanusa|37.27|13.97|14|12051|2523638
it-capo-d-orlando|IT15|Capo d'Orlando|38.14|14.73|14|12038|2525384
it-zevio|IT20|Zevio|45.37|11.13|14|12035|3163878
it-sant-arpino|IT04|Sant'Arpino|40.96|14.25|14|12028|3167368
it-cerro-maggiore|IT09|Cerro Maggiore|45.59|8.95|14|12027|3179027
it-villa-adriana|IT07|Villa Adriana|41.95|12.77|14|12008|7506720
it-rubiera|IT05|Rubiera|44.65|10.78|14|12001|3168820
it-raffadali|IT15|Raffadali|37.4|13.53|14|11992|2523654
it-campodarsego|IT20|Campodarsego|45.5|11.92|14|11971|3180983
it-tarquinia|IT07|Tarquinia|42.25|11.76|14|11949|3165919
pl-kozy|PL83|Kozy|49.85|19.15|14|11920|3094831
it-fagnano-olona-bergoro|IT09|Fagnano Olona-Bergoro|45.67|8.86|14|11906|3177279
it-ronchi-dei-legionari|IT06|Ronchi dei Legionari|45.83|13.5|14|11902|3169015
it-solofra|IT04|Solofra|40.83|14.84|14|11886|3166420
it-pollena-trocchia|IT04|Pollena Trocchia|40.85|14.38|14|11880|6534255
it-menfi|IT15|Menfi|37.6|12.97|14|11874|2524179
it-bagnolo-mella|IT09|Bagnolo Mella|45.43|10.19|14|11871|3182500
it-mazzarino|IT15|Mazzarino|37.3|14.21|14|11870|2524200
it-san-prisco|IT04|San Prisco|41.09|14.28|14|11869|3167793
pl-wegorzewo|PL85|Węgorzewo|54.22|21.74|14|11864|756048
pl-kowary|PL72|Kowary|50.79|15.84|14|11834|3094934
it-san-martino-buon-albergo|IT20|San Martino Buon Albergo|45.42|11.1|14|11818|3168030
it-caselle-torinese|IT12|Caselle Torinese|45.17|7.64|14|11817|3179911
it-turi|IT13|Turi|40.92|17.02|14|11813|3165094
pl-janow-lubelski|PL75|Janów Lubelski|50.71|22.41|14|11811|770425
it-policoro|IT02|Policoro|40.21|16.68|14|11810|3170384
pl-pinczow|PL84|Pińczów|50.52|20.53|14|11806|762201
pl-brzeszcze|PL77|Brzeszcze|49.98|19.15|14|11787|3102444
it-trezzo-sull-adda|IT09|Trezzo sull'Adda|45.61|9.51|14|11782|3165197
it-civita-castellana|IT07|Civita Castellana|42.29|12.41|14|11745|3178595
it-pescantina|IT20|Pescantina|45.49|10.87|14|11743|3171169
pl-miechow|PL77|Miechów|50.36|20.03|14|11735|764917
it-sala-consilina|IT04|Sala Consilina|40.4|15.59|14|11734|3168699
it-priolo-gargallo|IT15|Priolo Gargallo|37.16|15.18|14|11724|2523679
it-riposto|IT15|Riposto|37.73|15.21|14|11719|2523612
it-guspini|IT14|Guspini|39.54|8.64|14|11704|2524546
it-cinisi|IT15|Cinisi|38.16|13.1|14|11704|2524987
it-santa-croce-sull-arno|IT16|Santa Croce sull'Arno|43.72|10.77|14|11685|3167658
it-guastalla|IT05|Guastalla|44.91|10.66|14|11682|3175693
it-pieve-emanuele|IT09|Pieve Emanuele|45.35|9.2|14|11680|6534212
it-taurianova|IT03|Taurianova|38.36|16.01|14|11676|2522971
it-tavagnacco|IT06|Tavagnacco|46.11|13.22|14|11638|3165896
it-cefalu|IT15|Cefalù|38.04|14.02|14|11613|2525041
it-valmadrera-caserta|IT09|Valmadrera-Caserta|45.85|9.36|14|11609|3164782
it-carpenedolo|IT09|Carpenedolo|45.36|10.43|14|11589|3180450
it-pescia|IT16|Pescia|43.89|10.69|14|11567|3171148
pl-czarnkow|PL86|Czarnków|52.9|16.56|14|11562|3101145
it-taviano|IT13|Taviano|39.98|18.08|14|11560|2522968
it-cassano-allo-ionio|IT03|Cassano Allo Ionio|39.78|16.33|14|11560|2525110
it-sant-agata-de-goti|IT04|Sant'Agata de'Goti|41.09|14.5|14|11558|3167647
it-giaveno|IT12|Giaveno|45.04|7.35|14|11540|3176130
it-pergine-valsugana|IT17|Pergine Valsugana|46.06|11.24|14|11538|3171214
it-varazze|IT08|Varazze|44.36|8.6|14|11534|3164709
it-sant-angelo-lodigiano|IT09|Sant'Angelo Lodigiano|45.24|9.41|14|11516|3167439
it-zagarolo|IT07|Zagarolo|41.84|12.82|14|11509|3163932
it-lastra-a-signa|IT16|Lastra a Signa|43.77|11.11|14|11504|3175074
it-riesi|IT15|Riesi|37.28|14.08|14|11503|2523616
it-montegranaro|IT10|Montegranaro|43.23|13.63|14|11493|3172896
pl-nowa-deba|PL80|Nowa Dęba|50.43|21.75|14|11489|763783
it-margherita-di-savoia|IT13|Margherita di Savoia|41.37|16.15|14|11488|3173958
it-opera|IT09|Opera|45.37|9.21|14|11481|3172000
it-mercato-san-severino|IT04|Mercato San Severino|40.78|14.75|14|11473|3173560
pl-wronki|PL86|Wronki|52.71|16.38|14|11462|3081350
it-lavagna|IT08|Lavagna|44.31|9.35|14|11455|3175024
it-mejaniga|IT20|Mejaniga|45.46|11.91|14|11434|8948732
it-sorso|IT14|Sorso|40.8|8.58|14|11419|3166346
it-fiano-romano|IT07|Fiano Romano|42.16|12.59|14|11417|3177046
pl-puck|PL82|Puck|54.72|18.41|14|11415|3087691
pl-wisla|PL83|Wisła|49.66|18.86|14|11379|3081874
it-bitetto|IT13|Bitetto|41.04|16.75|14|11374|3181996
it-surbo|IT13|Surbo|40.39|18.13|14|11363|3166021
it-ficarazzi|IT15|Ficarazzi|38.09|13.46|14|11356|2524765
it-quartucciu|IT14|Quartucciu|39.25|9.18|14|11347|2523666
it-venosa|IT02|Venosa|40.96|15.81|14|11328|3164592
it-castel-san-giovanni|IT05|Castel San Giovanni|45.06|9.44|14|11308|3179485
pl-dabrowa-tarnowska|PL77|Dąbrowa Tarnowska|50.17|20.99|14|11291|773569
it-borgaro-torinese|IT12|Borgaro Torinese|45.15|7.66|14|11291|3181850
pl-drawsko-pomorskie|PL87|Drawsko Pomorskie|53.53|15.81|14|11275|3100139
it-concesio|IT09|Concesio|45.61|10.22|14|11262|6534249
it-ponte-san-pietro|IT09|Ponte San Pietro|45.71|9.59|14|11256|3170218
it-capoterra|IT14|Capoterra|39.18|8.97|14|11255|2525379
it-vetralla|IT07|Vetralla|42.32|12.07|14|11231|3164472
it-torre-del-lago-puccini|IT16|Torre del Lago Puccini|43.83|10.29|14|11230|3165455
it-vieste|IT13|Vieste|41.88|16.17|14|11227|3164387
it-arenzano|IT08|Arenzano|44.41|8.68|14|11226|3182887
it-piedimonte-matese|IT04|Piedimonte Matese|41.35|14.37|14|11220|6534279
it-pontecagnano|IT04|Pontecagnano|40.64|14.88|14|11211|3170293
it-santa-maria-la-carita|IT04|Santa Maria La Carità|40.72|14.51|14|11210|6534269
it-calvizzano|IT04|Calvizzano|40.91|14.19|14|11194|3181140
it-baranzate|IT09|Baranzate|45.53|9.12|14|11190|3182410
it-osio-sotto|IT09|Osio Sotto|45.62|9.59|14|11181|6534213
it-montelupo-fiorentino|IT16|Montelupo Fiorentino|43.73|11.01|14|11177|3172861
it-alba-adriatica|IT01|Alba Adriatica|42.83|13.93|14|11165|6534273
it-gemona|IT06|Gemona|46.27|13.12|14|11141|3176234
it-borgo-san-dalmazzo|IT12|Borgo San Dalmazzo|44.34|7.49|14|11128|3181757
it-castel-san-pietro-terme|IT05|Castel San Pietro Terme|44.4|11.59|14|11081|3179479
pl-warka|PL78|Warka|51.78|21.19|14|11048|756151
it-isola-di-capo-rizzuto|IT03|Isola di Capo Rizzuto|38.96|17.09|14|11045|2524495
it-cassina-de-pecchi|IT09|Cassina de' Pecchi|45.52|9.36|14|11042|3179787
it-umbertide|IT18|Umbertide|43.3|12.34|14|11040|3165052
it-loano|IT08|Loano|44.13|8.26|14|11014|3174649
it-scandiano|IT05|Scandiano|44.6|10.7|14|11010|3166989
it-sant-antioco|IT14|Sant'Antioco|39.07|8.45|14|10997|2523297
pl-nowe-miasto-lubawskie|PL85|Nowe Miasto Lubawskie|53.42|19.6|14|10997|3090613
pl-miedzychod|PL86|Międzychód|52.6|15.9|14|10994|3091983
it-giffoni-valle-piana|IT04|Giffoni Valle Piana|40.72|14.94|14|10992|3176125
it-parete|IT04|Parete|40.96|14.16|14|10989|6534278
it-lentate-sul-seveso|IT09|Lentate sul Seveso|45.68|9.12|14|10981|3174888
it-rivarolo-canavese|IT12|Rivarolo Canavese|45.33|7.72|14|10978|3169253
it-borgosesia|IT12|Borgosesia|45.72|8.27|14|10967|3181749
it-matino|IT13|Matino|40.03|18.14|14|10966|3173711
pl-koronowo|PL73|Koronowo|53.31|17.94|14|10965|3095192
it-lonate-pozzolo|IT09|Lonate Pozzolo|45.59|8.75|14|10958|3174608
pl-miastko|PL82|Miastko|54|16.98|14|10954|3092080
it-santarcangelo|IT05|Santarcangelo|44.06|12.45|14|10934|3167373
it-san-martino-di-lupari|IT20|San Martino di Lupari|45.65|11.86|14|10931|3168018
it-muggia|IT06|Muggia|45.6|13.77|14|10929|3172483
it-biassono|IT09|Biassono|45.63|9.27|14|10897|3182066
it-massarosa|IT16|Massarosa|43.87|10.34|14|10881|3173754
it-paullo|IT09|Paullo|45.42|9.4|14|10877|3171370
pl-bukowno|PL77|Bukowno|50.26|19.46|14|10874|3102076
it-nonantola|IT05|Nonantola|44.68|11.04|14|10867|3172217
pl-rogozno|PL86|Rogoźno|52.75|16.99|14|10859|3087072
it-chiampo|IT20|Chiampo|45.55|11.28|14|10857|3178884
it-nave|IT09|Nave|45.58|10.28|14|10848|3172363
it-sedriano|IT09|Sedriano|45.49|8.97|14|10833|3166822
pl-ciechocinek|PL73|Ciechocinek|52.88|18.8|14|10832|3101426
it-camponogara|IT20|Camponogara|45.38|12.09|14|10817|3180937
it-bellizzi|IT04|Bellizzi|40.62|14.95|14|10811|6534272
pl-sycow|PL72|Syców|51.31|17.72|14|10809|3083921
it-isola-del-liri|IT07|Isola del Liri|41.69|13.6|14|10805|3175427
it-artena|IT07|Artena|41.74|12.91|14|10805|3182778
it-taurisano|IT13|Taurisano|39.96|18.21|14|10799|2522970
it-stradella|IT09|Stradella|45.07|9.3|14|10785|3166114
pl-gora-kalwaria|PL78|Góra Kalwaria|51.98|21.22|14|10777|771870
it-bitritto|IT13|Bitritto|41.04|16.83|14|10773|3181994
it-trofarello|IT12|Trofarello|44.98|7.75|14|10763|3165142
it-bernalda|IT02|Bernalda|40.41|16.69|14|10763|3182153
it-olgiate-comasco|IT09|Olgiate Comasco|45.78|8.97|14|10733|3172067
it-castel-mella|IT09|Castel Mella|45.5|10.15|14|10725|3179555
it-laives|IT17|Laives|46.43|11.34|14|10710|3175235
it-villa-carcina|IT09|Villa Carcina|45.63|10.2|14|10695|3164308
it-san-gennaro-vesuviano|IT04|San Gennaro Vesuviano|40.86|14.52|14|10684|3168341
it-porto-tolle|IT20|Porto Tolle|44.95|12.32|14|10666|3170070
pl-wloszczowa|PL84|Włoszczowa|50.85|19.97|14|10661|3081699
pl-kolno|PL81|Kolno|53.41|21.93|14|10659|768785
it-montefiascone|IT07|Montefiascone|42.54|12.03|14|10637|3172931
it-alassio|IT08|Alassio|44|8.17|14|10623|3183366
pl-lobez|PL87|Łobez|53.64|15.62|14|10609|3093158
it-chiugiana-la-commenda|IT18|Chiugiana-La Commenda|43.1|12.31|14|10604|8948749
it-campi-salentina|IT13|Campi Salentina|40.4|18.02|14|10596|3181005
pl-monki|PL81|Mońki|53.4|22.8|14|10577|764421
it-gricignano-di-aversa|IT04|Gricignano di Aversa|40.98|14.23|14|10559|3175825
it-macerata-campania|IT04|Macerata Campania|41.06|14.28|14|10558|3174378
pl-drezdenko|PL76|Drezdenko|52.84|15.83|14|10541|3100127
it-san-cesareo|IT07|San Cesareo|41.82|12.8|14|10529|3168485
it-lido-di-jesolo|IT20|Lido di Jesolo|45.51|12.65|14|10523|3174742
it-montesarchio|IT04|Montesarchio|41.06|14.64|14|10516|3172740
pl-dobre-miasto|PL85|Dobre Miasto|53.99|20.4|14|10514|773148
it-noale|IT20|Noale|45.55|12.06|14|10500|3172252
it-locri|IT03|Locri|38.24|16.26|14|10486|2524371
it-castano-primo|IT09|Castano Primo|45.55|8.78|14|10478|3179749
it-morbegno|IT09|Morbegno|46.14|9.57|14|10472|3172617
pl-kolbuszowa|PL80|Kolbuszowa|50.24|21.78|14|10442|768805
it-casalmaggiore|IT09|Casalmaggiore|44.99|10.42|14|10438|3180177
it-santena|IT12|Santena|44.95|7.77|14|10437|6534258
it-rivalta-di-torino|IT12|Rivalta di Torino|45.03|7.52|14|10411|3169262
it-beccacivetta-azzano|IT20|Beccacivetta-Azzano|45.37|10.96|14|10402|6534219
it-maniago|IT06|Maniago|46.17|12.71|14|10395|3174084
it-novellara|IT05|Novellara|44.84|10.73|14|10393|3172177
it-sant-ambrogio-di-valpollicella|IT20|Sant'Ambrogio di Valpollicella|45.52|10.84|14|10384|3167513
pl-bystrzyca-klodzka|PL72|Bystrzyca Kłodzka|50.3|16.64|14|10375|3101968
it-macomer|IT14|Macomer|40.26|8.77|14|10375|3174367
it-aci-sant-antonio|IT15|Aci Sant'Antonio|37.6|15.12|13|10373|2525789
it-arluno|IT09|Arluno|45.5|8.94|13|10362|3182835
it-caldogno-rettorgole-cresole|IT20|Caldogno-Rettorgole-Cresole|45.61|11.5|13|10361|3181209
pl-biskupiec|PL85|Biskupiec|53.86|20.96|13|10340|775890
it-boscotrecase|IT04|Boscotrecase|40.77|14.46|13|10331|3181680
it-cameri|IT12|Cameri|45.5|8.66|13|10330|3181096
pl-trzebiatow|PL87|Trzebiatów|54.06|15.26|13|10322|3083145
pl-karczew|PL78|Karczew|52.08|21.25|13|10319|769539
it-martinsicuro|IT01|Martinsicuro|42.88|13.91|13|10317|3173833
it-porto-recanati|IT10|Porto Recanati|43.43|13.66|13|10308|3170075
it-alatri|IT07|Alatri|41.73|13.34|13|10308|3183365
it-la-maddalena|IT14|La Maddalena|41.21|9.41|13|10297|3175217
it-corleone|IT15|Corleone|37.81|13.3|13|10290|2524928
it-spresiano|IT20|Spresiano|45.78|12.26|13|10287|3166227
it-montegrotto-terme|IT20|Montegrotto Terme|45.33|11.79|13|10276|3172890
it-induno-olona|IT09|Induno Olona|45.85|8.84|13|10258|3175521
it-mandello-del-lario|IT09|Mandello del Lario|45.92|9.32|13|10255|3174107
pl-parczew|PL75|Parczew|51.64|22.9|13|10249|762643
it-ponzano|IT20|Ponzano|45.72|12.2|13|10238|3218772
pl-olesno|PL79|Olesno|50.88|18.42|13|10236|3090158
it-procida|IT04|Procida|40.76|14.01|13|10228|3169807
it-belmonte-mezzagno|IT15|Belmonte Mezzagno|38.05|13.39|13|10208|2525573
it-partanna|IT15|Partanna|37.73|12.89|13|10200|2523872
it-massa-lubrense|IT04|Massa Lubrense|40.61|14.37|13|10192|3173760
it-san-pancrazio-salentino|IT13|San Pancrazio Salentino|40.42|17.83|13|10184|3167903
pl-kudowa-zdroj|PL72|Kudowa-Zdrój|50.44|16.24|13|10176|3094303
it-nicosia|IT15|Nicosia|37.75|14.39|13|10174|2524009
it-vinovo|IT12|Vinovo|44.95|7.63|13|10173|6534259
it-leno|IT09|Leno|45.37|10.22|13|10172|3174892
it-cervinara|IT04|Cervinara|41.02|14.61|13|10150|6534229
it-ramacca|IT15|Ramacca|37.39|14.69|13|10137|2523644
it-trecastagni|IT15|Trecastagni|37.62|15.08|13|10135|2522865
it-altavilla-vicentina|IT20|Altavilla Vicentina|45.51|11.47|13|10128|3183169
it-creazzo|IT20|Creazzo|45.53|11.48|13|10124|3177845
it-lizzano|IT13|Lizzano|40.39|17.45|13|10116|3174653
it-gardone-val-trompia|IT09|Gardone Val Trompia|45.69|10.19|13|10113|3176311
it-casteldaccia|IT15|Casteldaccia|38.05|13.53|13|10091|2525102
pl-sulecin|PL77|Sulęcin|52.44|15.12|13|10090|3084237
it-cologno-al-serio|IT09|Cologno al Serio|45.58|9.71|13|10089|3178285
pl-poniatowa|PL75|Poniatowa|51.18|22.13|13|10056|761546
pl-skwierzyna|PL76|Skwierzyna|52.6|15.51|13|10051|3085656
it-campobello-di-licata|IT15|Campobello di Licata|37.26|13.92|13|10047|2525426
it-castelnovo-ne-monti|IT05|Castelnovo ne'Monti|44.44|10.4|13|10046|3179546
it-gambettola|IT05|Gambettola|44.12|12.34|13|10034|3176334
it-villa-literno|IT04|Villa Literno|41.01|14.08|13|10027|3164219
it-montignoso|IT16|Montignoso|44.02|10.17|13|10023|3172669
it-priverno|IT07|Priverno|41.47|13.18|13|10005|3169811
it-lavinio|IT07|Lavinio|41.5|12.59|13|10000|7302105
pl-murowana-goslina|PL86|Murowana Goślina|52.57|17.01|13|9989|3091293
pl-makow-mazowiecki|PL78|Maków Mazowiecki|52.86|21.1|13|9978|765430
pl-strzelce-krajenskie|PL76|Strzelce Krajeńskie|52.88|15.53|13|9978|3084421
pl-krzeszowice|PL77|Krzeszowice|50.14|19.63|13|9978|3094490
it-terrasini|IT15|Terrasini|38.15|13.08|13|9973|2522952
it-orzinuovi|IT09|Orzinuovi|45.4|9.92|13|9973|3171869
it-casaluce|IT04|Casaluce|41|14.2|13|9969|3180161
it-celano|IT01|Celano|42.08|13.52|13|9966|3179216
pl-ozimek|PL79|Ozimek|50.68|18.21|13|9963|3089583
it-randazzo|IT15|Randazzo|37.88|14.95|13|9949|2523641
pl-pawlowice|PL83|Pawłowice|49.96|18.72|13|9929|3089340
it-sant-agata-di-militello|IT15|Sant'Agata di Militello|38.07|14.64|13|9916|2523347
pl-blachownia|PL83|Blachownia|50.78|18.96|13|9891|3103274
it-pontassieve|IT16|Pontassieve|43.77|11.43|13|9890|3170317
it-campobello-di-mazara|IT15|Campobello di Mazara|37.63|12.75|13|9883|2525425
pl-nadarzyn|PL78|Nadarzyn|52.09|20.81|13|9881|764194
it-castel-goffredo|IT09|Castel Goffredo|45.29|10.47|13|9871|3179675
it-acri|IT03|Acri|39.5|16.39|13|9862|2525772
it-ripa-pozzi-querceta-ponterosso|IT16|Ripa-Pozzi-Querceta-Ponterosso|43.98|10.2|13|9859|3169682
it-siano|IT04|Siano|40.8|14.69|13|9855|3166561
it-alfonsine|IT05|Alfonsine|44.51|12.04|13|9838|3183287
it-botticino|IT09|Botticino|45.53|10.31|13|9837|3181662
it-gerenzano|IT09|Gerenzano|45.64|9|13|9835|6534236
it-sant-agata-li-battiati|IT15|Sant'Agata Li Battiati|37.56|15.08|13|9828|6534276
pl-nowy-dwor-gdanski|PL82|Nowy Dwór Gdański|54.21|19.12|13|9822|3090502
it-mussomeli|IT15|Mussomeli|37.58|13.75|13|9818|2524028
it-torre-santa-susanna|IT13|Torre Santa Susanna|40.47|17.74|13|9810|3165420
it-quarrata|IT16|Quarrata|43.85|10.98|13|9805|3169713
pl-sucha-beskidzka|PL77|Sucha Beskidzka|49.74|19.59|13|9801|3084300
it-capaci|IT15|Capaci|38.17|13.24|13|9779|2525392
it-ariano-irpino-martiri|IT04|Ariano Irpino-Martiri|41.16|15.11|13|9779|3182854
it-lurate-caccivio|IT09|Lurate Caccivio|45.77|9|13|9776|3174435
pl-sztum|PL82|Sztum|53.92|19.03|13|9766|3083616
it-uboldo|IT09|Uboldo|45.62|9|13|9762|6534237
it-gualdo-tadino|IT18|Gualdo Tadino|43.23|12.78|13|9748|3175722
it-borgo-san-lorenzo|IT16|Borgo San Lorenzo|43.96|11.39|13|9716|3181754
it-li-punti-san-giovanni|IT14|Li Punti-San Giovanni|40.76|8.49|13|9681|3205826
it-recco|IT08|Recco|44.36|9.14|13|9680|3169539
pl-kozuchow|PL76|Kożuchów|51.75|15.59|13|9679|3094832
it-polistena|IT03|Polistena|38.41|16.07|13|9672|2523738
it-melito-di-porto-salvo|IT03|Melito di Porto Salvo|37.93|15.75|13|9663|2524181
pl-lwowek-slaski|PL72|Lwówek Śląski|51.11|15.59|13|9657|3092638
it-capodrise|IT04|Capodrise|41.04|14.31|13|9654|3180682
it-albisola-superiore|IT08|Albisola Superiore|44.34|8.51|13|9635|6534243
it-marsciano|IT18|Marsciano|42.92|12.35|13|9631|3173870
it-pero|IT09|Pero|45.51|9.09|13|9626|6534238
pl-ryki|PL75|Ryki|51.63|21.93|13|9619|759852
it-nembro|IT09|Nembro|45.74|9.76|13|9617|3172330
pl-ustrzyki-dolne|PL80|Ustrzyki Dolne|49.43|22.59|13|9610|756280
it-sambuceto|IT01|Sambuceto|42.42|14.19|13|9596|8378897
pl-czarna-bialostocka|PL81|Czarna Białostocka|53.31|23.28|13|9592|773941
it-terralba|IT14|Terralba|39.72|8.64|13|9583|2522958
it-aradeo|IT13|Aradeo|40.13|18.13|13|9570|3182935
it-racale|IT13|Racale|39.96|18.09|13|9542|2523660
it-ovada|IT12|Ovada|44.64|8.64|13|9542|3171771
it-pieve-di-soligo|IT20|Pieve di Soligo|45.9|12.17|13|9516|3170744
it-trescine|IT04|Trescine|41.02|14.62|13|9509|3165227
it-finale-ligure|IT08|Finale Ligure|44.17|8.34|13|9495|3176982
pl-kruszwica|PL73|Kruszwica|52.68|18.33|13|9494|3094585
it-fiumefreddo-sicilia|IT15|Fiumefreddo Sicilia|37.79|15.21|13|9483|2524742
it-carmiano|IT13|Carmiano|40.34|18.04|13|9472|3180495
it-castelli-calepio|IT09|Castelli Calepio|45.61|9.89|13|9459|3179625
it-san-marzano-sul-sarno|IT04|San Marzano sul Sarno|40.78|14.58|13|9449|3167996
pl-wasilkow|PL81|Wasilków|53.2|23.21|13|9440|756120
it-spilimbergo|IT06|Spilimbergo|46.11|12.89|13|9422|3166262
it-bagni-di-tivoli|IT07|Bagni di Tivoli|41.95|12.72|13|9418|3182533
it-altopascio|IT16|Altopascio|43.82|10.68|13|9413|3183147
pl-orneta|PL85|Orneta|54.11|20.13|13|9412|763066
pl-pieszyce|PL72|Pieszyce|50.71|16.58|13|9406|3089065
it-paese|IT20|Paese|45.67|12.16|13|9395|3171710
it-forlimpopoli|IT05|Forlimpopoli|44.19|12.13|13|9392|3176743
it-alberobello|IT13|Alberobello|40.78|17.24|13|9391|3183330
pl-czersk|PL82|Czersk|53.8|17.98|13|9390|3100984
pl-niepolomice|PL77|Niepołomice|50.04|20.22|13|9384|763903
it-venafro|IT11|Venafro|41.48|14.05|13|9384|3164621
it-mascali|IT15|Mascali|37.76|15.2|13|9377|2524237
it-molinella|IT05|Molinella|44.62|11.67|13|9377|3173276
it-cittanova|IT03|Cittanova|38.35|16.08|13|9368|2524976
it-santa-flavia|IT15|Santa Flavia|38.1|13.53|13|9365|2523352
it-paceco|IT15|Paceco|37.98|12.56|13|9358|2523942
it-scalea|IT03|Scalea|39.81|15.8|13|9344|2523207
it-san-zeno-san-giuseppe|IT20|San Zeno-San Giuseppe|45.76|11.76|13|9334|8948750
pl-ziebice|PL72|Ziębice|50.6|17.04|13|9328|3080226
it-fiuggi|IT07|Fiuggi|41.8|13.22|13|9325|3176946
it-patti|IT15|Patti|38.15|14.96|13|9321|2523864
it-martano|IT13|Martano|40.2|18.3|13|9320|3173857
it-bedizzole|IT09|Bedizzole|45.51|10.42|13|9320|6534215
it-fiume-veneto|IT06|Fiume Veneto|45.93|12.74|13|9313|3176927
pl-wojkowice|PL83|Wojkowice|50.37|19.04|13|9311|3081636
pl-lubawa|PL85|Lubawa|53.5|19.75|13|9302|3093028
it-san-valentino-torio|IT04|San Valentino Torio|40.79|14.6|13|9300|3167219
it-cividale-del-friuli|IT06|Cividale del Friuli|46.09|13.43|13|9290|3178605
it-trabia|IT15|Trabia|38|13.63|13|9276|2522883
it-treviolo|IT09|Treviolo|45.67|9.61|13|9266|6534248
it-marostica|IT20|Marostica|45.75|11.66|13|9264|3173878
it-sannicandro-di-bari|IT13|Sannicandro di Bari|41|16.8|13|9261|3167941
it-massa-lombarda|IT05|Massa Lombarda|44.45|11.82|13|9253|3173761
it-castellarano|IT05|Castellarano|44.52|10.74|13|9251|3179649
it-lana|IT17|Lana|46.61|11.16|13|9244|3175177
it-minervino-murge|IT13|Minervino Murge|41.08|16.08|13|9242|3173404
it-maranello|IT05|Maranello|44.53|10.87|13|9228|3174032
pl-sepolno-krajenskie|PL73|Sępólno Krajeńskie|53.45|17.53|13|9223|3086153
it-zafferana-etnea|IT15|Zafferana Etnea|37.68|15.1|13|9214|2522696
it-castelletto-sopra-ticino|IT12|Castelletto Sopra Ticino|45.72|8.63|13|9213|3179629
pl-szubin|PL73|Szubin|53.01|17.74|13|9206|3083611
it-gavirate|IT09|Gavirate|45.84|8.73|13|9206|3176261
it-anagni|IT07|Anagni|41.74|13.16|13|9206|3183098
it-montescaglioso|IT02|Montescaglioso|40.55|16.67|13|9205|3172739
pl-wysokie-mazowieckie|PL81|Wysokie Mazowieckie|52.92|22.52|13|9203|754479
it-pulsano|IT13|Pulsano|40.38|17.36|13|9197|3169760
it-monteforte-irpino|IT04|Monteforte Irpino|40.9|14.74|13|9189|3172921
pl-suchedniow|PL84|Suchedniów|51.05|20.83|13|9184|757886
pl-janikowo|PL73|Janikowo|52.75|18.11|13|9169|3097688
it-san-sebastiano-al-vesuvio|IT04|San Sebastiano al Vesuvio|40.84|14.36|13|9167|3167742
it-racconigi|IT12|Racconigi|44.77|7.68|13|9156|3169647
pl-wolbrom|PL77|Wolbrom|50.38|19.76|13|9146|3081495
pl-puszczykowo|PL86|Puszczykowo|52.29|16.85|13|9143|3087640
it-cecchina|IT07|Cecchina|41.7|12.65|13|9141|3179241
it-noventa|IT20|Noventa|45.41|11.95|13|9131|6534220
it-avigliana|IT12|Avigliana|45.08|7.4|13|9099|3182634
it-ruffano|IT13|Ruffano|39.98|18.25|13|9091|2523569
it-marano-vicentino|IT20|Marano Vicentino|45.7|11.43|13|9084|3174014
it-troina|IT15|Troina|37.78|14.6|13|9081|2522849
it-pavullo-nel-frignano|IT05|Pavullo nel Frignano|44.33|10.84|13|9063|3171355
it-bernareggio|IT09|Bernareggio|45.65|9.41|13|9061|6534286
pl-chelmek|PL77|Chełmek|50.1|19.25|13|9059|3101812
it-usmate-velate|IT09|Usmate-Velate|45.65|9.36|13|9059|3165018
it-finale-emilia|IT05|Finale Emilia|44.83|11.29|13|9044|3176983
it-barano-d-ischia|IT04|Barano d'Ischia|40.71|13.93|13|9044|3182411
pl-kamien-pomorski|PL87|Kamień Pomorski|53.97|14.77|13|9036|3096765
it-rocca-priora|IT07|Rocca Priora|41.77|12.77|13|9034|3169149
it-motta-sant-anastasia|IT15|Motta Sant'Anastasia|37.51|14.97|13|9025|2524041
it-verano-brianza|IT09|Verano Brianza|45.69|9.22|13|9021|6534247
pl-zuromin|PL78|Żuromin|53.07|19.91|13|9019|3079942
it-crevalcore|IT05|Crevalcore|44.72|11.15|13|9017|3177814
it-bordighera|IT08|Bordighera|43.78|7.66|13|9016|3181864
it-locate-di-triulzi|IT09|Locate di Triulzi|45.36|9.23|13|9010|3174645
pl-zychlin|PL74|Żychlin|52.24|19.63|13|9009|3079897
it-venturina|IT16|Venturina|43.03|10.6|13|9004|3164572
it-cislago|IT09|Cislago|45.66|8.97|13|8997|3178640
it-cermenate|IT09|Cermenate|45.7|9.08|13|8995|3179070
it-bellinzago-novarese|IT12|Bellinzago Novarese|45.57|8.64|13|8993|3182221
it-cavarzere|IT20|Cavarzere|45.14|12.08|13|8992|3179294
pl-opalenica|PL86|Opalenica|52.31|16.41|13|8991|3090076
it-atripalda|IT04|Atripalda|40.92|14.83|13|8974|3182696
pl-kostrzyn|PL86|Kostrzyn|52.4|17.23|13|8965|3095058
it-castenaso|IT05|Castenaso|44.51|11.47|13|8961|3179441
pl-stary-sacz|PL77|Stary Sącz|49.56|20.63|13|8959|758282
it-budrio|IT05|Budrio|44.54|11.53|13|8941|3181443
it-anzola-dell-emilia|IT05|Anzola dell'Emilia|44.54|11.21|13|8927|3183002
it-cairo-montenotte|IT08|Cairo Montenotte|44.4|8.28|13|8925|3181259
it-martinengo|IT09|Martinengo|45.57|9.77|13|8922|3173839
it-amantea|IT03|Amantea|39.13|16.08|13|8917|2525727
it-san-marzano-di-san-giuseppe|IT13|San Marzano di San Giuseppe|40.45|17.5|13|8916|3167997
pl-sroda-slaska|PL72|Środa Śląska|51.16|16.6|13|8912|3085047
it-cavriago|IT05|Cavriago|44.69|10.53|13|8912|3179254
it-cornate-d-adda|IT09|Cornate d'Adda|45.63|9.47|13|8905|3178073
it-copparo|IT05|Copparo|44.89|11.82|13|8903|3178137
it-latisana|IT06|Latisana|45.77|13.01|13|8896|3175055
it-porto-santo-stefano|IT16|Porto Santo Stefano|42.44|11.12|13|8892|3170071
it-roncadelle|IT09|Roncadelle|45.53|10.15|13|8892|6535203
it-matelica|IT10|Matelica|43.26|13.01|13|8891|3173722
it-besozzo|IT09|Besozzo|45.85|8.67|13|8883|3182111
it-ugento|IT13|Ugento|39.93|18.16|13|8875|2522833
it-villalba|IT07|Villalba|41.95|12.73|13|8831|8394394
it-ozzano-dell-emilia|IT05|Ozzano dell'Emilia|44.44|11.48|13|8825|6534261
pl-radzymin|PL78|Radzymin|52.42|21.18|13|8818|760684
it-capriolo|IT09|Capriolo|45.63|9.93|13|8817|3180608
it-canelli|IT12|Canelli|44.72|8.29|13|8805|3180850
it-vignate|IT09|Vignate|45.5|9.38|13|8800|3164352
it-lerici|IT08|Lerici|44.08|9.91|13|8793|3174856
it-medicina-buda|IT05|Medicina-Buda|44.48|11.64|13|8791|3173660
it-ittiri|IT14|Ittiri|40.59|8.57|13|8781|3175388
it-marconia|IT02|Marconia|40.36|16.69|13|8781|8224859
pl-opole-lubelskie|PL75|Opole Lubelskie|51.15|21.97|13|8780|763107
it-aragona|IT15|Aragona|37.4|13.62|13|8779|2525693
it-dolianova|IT14|Dolianova|39.38|9.18|13|8778|2524844
it-san-vendemiano|IT20|San Vendemiano|45.89|12.35|13|8776|3167213
it-spilamberto|IT05|Spilamberto|44.53|11.02|13|8770|3166263
it-conselve|IT20|Conselve|45.23|11.87|13|8768|3178180
it-sabaudia|IT07|Sabaudia|41.3|13.03|13|8743|3168764
pl-strzyzow|PL80|Strzyżów|49.87|21.79|13|8739|757957
it-parabita|IT13|Parabita|40.05|18.13|13|8739|3171483
it-magnago|IT09|Magnago|45.58|8.8|13|8726|3174250
it-camposampiero|IT20|Camposampiero|45.56|11.94|12|8722|3180920
pl-poreba|PL83|Poręba|50.49|19.34|12|8718|3088273
it-ferrandina|IT02|Ferrandina|40.5|16.45|12|8718|3177094
it-costa-volpino|IT09|Costa Volpino|45.83|10.1|12|8705|3177885
it-pieve-a-nievole|IT16|Pieve a Nievole|43.88|10.8|12|8704|6534242
it-soresina|IT09|Soresina|45.29|9.86|12|8700|3166365
it-scorze|IT20|Scorzè|45.57|12.11|12|8699|3166866
pl-wieruszow|PL74|Wieruszów|51.29|18.16|12|8692|3082176
it-mirto|IT03|Mirto|39.6|16.77|12|8684|2524129
pl-polczyn-zdroj|PL87|Połczyn-Zdrój|53.76|16.1|12|8682|3088477
pl-pobiedziska|PL86|Pobiedziska|52.48|17.29|12|8677|3088749
it-concordia-sagittaria|IT20|Concordia Sagittaria|45.76|12.82|12|8677|3178203
it-san-maurizio|IT12|San Maurizio|45.22|7.63|12|8676|3167990
pl-kalety|PL83|Kalety|50.56|18.89|12|8670|3096911
it-san-severino-marche|IT10|San Severino Marche|43.23|13.18|12|8655|3167732
pl-grodkow|PL79|Grodków|50.7|17.38|12|8654|3098333
it-san-gavino-monreale|IT14|San Gavino Monreale|39.55|8.79|12|8647|2523482
it-valeggio-sul-mincio|IT20|Valeggio sul Mincio|45.35|10.74|12|8641|3164924
it-nizza-monferrato|IT12|Nizza Monferrato|44.77|8.36|12|8633|3172253
it-corridonia|IT10|Corridonia|43.25|13.51|12|8626|3178014
it-sorisole|IT09|Sorisole|45.73|9.64|12|8614|3166356
it-serramanna|IT14|Serramanna|39.42|8.92|12|8608|2523148
it-garlasco|IT09|Garlasco|45.2|8.92|12|8607|3176299
it-cuorgne|IT12|Cuorgnè|45.39|7.65|12|8581|3177695
it-santa-lucia-di-piave|IT20|Santa Lucia di Piave|45.86|12.29|12|8581|3218581
it-turate|IT09|Turate|45.66|9|12|8581|6535757
it-san-giorgio-del-sannio|IT04|San Giorgio del Sannio|41.07|14.85|12|8579|3168305
it-bagnacavallo|IT05|Bagnacavallo|44.41|11.98|12|8550|3182552
it-sortino|IT15|Sortino|37.16|15.03|12|8532|2523049
it-bussero|IT09|Bussero|45.53|9.37|12|8529|6534246
it-pessano-con-bornago|IT09|Pessano Con Bornago|45.55|9.38|12|8524|6534239
it-torri-di-quartesolo|IT20|Torri di Quartesolo|45.52|11.62|12|8522|3165394
pl-wola|PL83|Wola|50.02|19.12|12|8508|3081604
it-bagnara-calabra|IT03|Bagnara Calabra|38.29|15.81|12|8505|2525616
it-salice-salentino|IT13|Salice Salentino|40.38|17.96|12|8499|3168658
it-san-nicolo|IT05|San Nicolò|45.06|9.61|12|8497|8556235
it-cesa|IT04|Cesa|40.96|14.23|12|8496|3178984
it-besana-in-brianza|IT09|Besana in Brianza|45.7|9.29|12|8490|3182119
pl-prabuty|PL82|Prabuty|53.76|19.21|12|8488|3088161
it-frignano|IT04|Frignano|41|14.18|12|8487|6534263
it-montecchio-emilia|IT05|Montecchio Emilia|44.7|10.45|12|8482|3172980
it-trescore-balneario|IT09|Trescore Balneario|45.69|9.84|12|8479|3165226
it-pietra-ligure|IT08|Pietra Ligure|44.15|8.28|12|8478|3170797
it-inverigo|IT09|Inverigo|45.74|9.22|12|8475|3175497
it-mercato|IT04|Mercato|40.72|14.94|12|8473|3173561
it-calcinato|IT09|Calcinato|45.46|10.41|12|8471|3181223
it-erchie|IT13|Erchie|40.44|17.74|12|8468|3177366
it-trebisacce|IT03|Trebisacce|39.87|16.53|12|8465|2522867
it-borgosatollo|IT09|Borgosatollo|45.48|10.24|12|8455|3181750
pl-jastrowie|PL86|Jastrowie|53.42|16.82|12|8452|3097420
it-cogliate|IT09|Cogliate|45.65|9.08|12|8450|6534937
it-trecase|IT04|Trecase|40.77|14.44|12|8446|6534270
pl-oborniki-slaskie|PL72|Oborniki Śląskie|51.3|16.91|12|8440|3090401
pl-zawadzkie|PL79|Zawadzkie|50.61|18.48|12|8439|3080538
it-sesto-calende|IT09|Sesto Calende|45.73|8.63|12|8434|3166604
it-la-loggia|IT12|La Loggia|44.95|7.67|12|8433|3175228
it-santa-margherita-ligure|IT08|Santa Margherita Ligure|44.33|9.21|12|8428|3167595
it-col-san-martino|IT20|Col San Martino|45.9|12.12|12|8425|3219783
it-casorate-primo|IT09|Casorate Primo|45.31|9.02|12|8424|3179809
it-broni|IT09|Broni|45.06|9.26|12|8420|3181507
it-bovalino-superiore|IT03|Bovalino Superiore|38.17|16.16|12|8418|2525512
it-grassina-ponte-a-ema|IT16|Grassina Ponte a Ema|43.73|11.3|12|8412|3170305
it-dolo|IT20|Dolo|45.43|12.08|12|8410|3177547
it-comacchio|IT05|Comacchio|44.69|12.18|12|8409|3178245
it-gessate|IT09|Gessate|45.55|9.44|12|8407|6534940
it-fino-mornasco|IT09|Fino Mornasco|45.74|9.05|12|8398|3176976
it-centobuchi|IT10|Centobuchi|42.9|13.85|12|8384|8468835
it-lugagnano|IT20|Lugagnano|45.43|10.88|12|8383|3174505
it-piazza-09|IT09|Piazza|45.51|10.42|12|8378|8948751
it-brandizzo|IT12|Brandizzo|45.18|7.84|12|8373|3181605
it-san-mauro-pascoli|IT05|San Mauro Pascoli|44.11|12.42|12|8372|3167979
it-itri|IT07|Itri|41.29|13.53|12|8360|3175392
it-palazzolo-acreide|IT15|Palazzolo Acreide|37.06|14.91|12|8357|2523922
it-tirano|IT09|Tirano|46.21|10.16|12|8348|3165647
it-isola-della-scala|IT20|Isola della Scala|45.27|11.01|12|8348|3175428
it-gorla-minore|IT09|Gorla Minore|45.64|8.9|12|8324|6534921
it-gavardo-sopraponte|IT09|Gavardo-Sopraponte|45.59|10.44|12|8323|3176277
pl-pelplin|PL82|Pelplin|53.93|18.7|12|8320|3089282
it-casarsa-della-delizia|IT06|Casarsa della Delizia|45.95|12.84|12|8320|3180045
it-castiglion-fiorentino|IT16|Castiglion Fiorentino|43.34|11.92|12|8315|3179405
it-portoferraio|IT16|Portoferraio|42.81|10.31|12|8296|3170094
it-molinetto|IT09|Molinetto|45.49|10.36|12|8296|9036384
it-castelfranco-di-sotto|IT16|Castelfranco di Sotto|43.7|10.75|12|8291|3179687
it-vigonovo-fontanafredda|IT06|Vigonovo-Fontanafredda|45.99|12.55|12|8283|3164319
it-capanne-prato-cinquale|IT16|Capanne-Prato-Cinquale|44|10.16|12|8270|3178670
it-castenedolo|IT09|Castenedolo|45.47|10.29|12|8264|3179440
it-pianoro|IT05|Pianoro|44.39|11.34|12|8257|3170937
it-cariati|IT03|Cariati|39.5|16.95|12|8255|2525352
it-soliera|IT05|Soliera|44.73|10.92|12|8251|3166426
it-san-giuseppe-jato|IT15|San Giuseppe Jato|37.97|13.19|12|8245|2523451
it-camisano-vicentino|IT20|Camisano Vicentino|45.52|11.71|12|8244|3181075
it-vaiano|IT16|Vaiano|43.97|11.12|12|8243|3164973
pl-ozarow-mazowiecki|PL78|Ożarów Mazowiecki|52.21|20.8|12|8237|762769
it-druento|IT12|Druento|45.13|7.58|12|8232|3177471
it-aviano|IT06|Aviano|46.07|12.59|12|8225|3182635
it-san-vittore-olona|IT09|San Vittore Olona|45.59|8.94|12|8225|6534948
it-gassino-torinese|IT12|Gassino Torinese|45.13|7.83|12|8211|3176285
it-cave|IT07|Cave|41.82|12.94|12|8210|3179288
it-mozzate|IT09|Mozzate|45.67|8.96|12|8204|3172495
it-castelleone|IT09|Castelleone|45.3|9.76|12|8198|3179636
pl-chocianow|PL72|Chocianów|51.42|15.9|12|8187|3101722
it-lonato|IT09|Lonato|45.46|10.48|12|8186|3174607
pl-lidzbark|PL85|Lidzbark|53.26|19.83|12|8177|3093439
it-oggiono|IT09|Oggiono|45.79|9.35|12|8177|3172101
it-santa-maria-maddalena|IT20|Santa Maria Maddalena|44.9|11.61|12|8174|3167529
it-salo|IT09|Salò|45.61|10.52|12|8165|3168633
pl-polaniec|PL84|Połaniec|50.43|21.28|12|8158|761652
it-calusco-d-adda|IT09|Calusco d'Adda|45.69|9.47|12|8157|3181165
it-santo-stefano-di-magra|IT08|Santo Stefano di Magra|44.15|9.92|12|8153|3167243
pl-praszka|PL79|Praszka|51.05|18.45|12|8150|3088135
it-succivo|IT04|Succivo|40.97|14.26|12|8148|6535292
it-vittuone|IT09|Vittuone|45.49|8.95|12|8146|3164026
it-sant-ilario-d-enza|IT05|Sant'Ilario d'Enza|44.76|10.45|12|8140|3167304
it-lequile|IT13|Lequile|40.31|18.14|12|8137|3174859
it-coccaglio|IT09|Coccaglio|45.56|9.97|12|8135|3178534
it-laveno|IT09|Laveno|45.91|8.62|12|8130|3175003
it-villafranca-tirrena|IT15|Villafranca Tirrena|38.24|15.44|12|8124|2522761
it-siniscola|IT14|Siniscola|40.57|9.7|12|8119|3166509
it-casapulla|IT04|Casapulla|41.08|14.29|12|8113|3180072
it-carrara-san-giorgio|IT20|Carrara San Giorgio|45.29|11.82|12|8101|6534282
it-torre-boldone|IT09|Torre Boldone|45.72|9.71|12|8092|3165471
pl-paczkow|PL79|Paczków|50.46|17.01|12|8081|3089566
it-santhia|IT12|Santhià|45.37|8.17|12|8079|3167314
it-tolmezzo|IT06|Tolmezzo|46.4|13.02|12|8078|3165584
it-noceto|IT05|Noceto|44.81|10.18|12|8076|3172241
it-bruino|IT12|Bruino|45.02|7.48|12|8070|3181488
it-piovene-rocchette|IT20|Piovene Rocchette|45.76|11.43|12|8069|3170655
it-castelnuovo-rangone|IT05|Castelnuovo Rangone|44.55|10.93|12|8064|3179514
it-toritto|IT13|Toritto|41|16.68|12|8060|3165513
pl-imielin|PL83|Imielin|50.15|19.19|12|8057|3097886
it-pogliano-milanese|IT09|Pogliano Milanese|45.54|8.99|12|8057|3170422
it-cutrofiano|IT13|Cutrofiano|40.13|18.2|12|8056|3177654
it-montoro-superiore|IT04|Montoro Superiore|40.82|14.8|12|8054|6534231
pl-zwolen|PL78|Zwoleń|51.36|21.59|12|8048|753004
it-clusone|IT09|Clusone|45.89|9.95|12|8032|3178541
it-elmas|IT14|Elmas|39.27|9.05|12|8025|2524820
it-san-pietro-in-casale|IT05|San Pietro in Casale|44.7|11.4|12|8022|3167824
it-mottella|IT09|Mottella|45.16|10.84|12|8019|6534565
it-casamicciola-terme|IT04|Casamicciola Terme|40.75|13.91|12|8011|6535295
pl-gorzyce|PL80|Gorzyce|50.67|21.84|12|8009|771729
it-villa-opicina|IT06|Villa Opicina|45.69|13.79|12|8009|3170443
pl-zelow|PL74|Zelów|51.46|19.22|12|8003|3080295
it-gattinara|IT12|Gattinara|45.61|8.36|12|8001|3176282
pl-osiek|PL77|Osiek|49.95|19.26|12|8000|3089924
it-montagnana|IT20|Montagnana|45.23|11.46|12|8000|3173110
it-cuggiono|IT09|Cuggiono|45.51|8.82|12|7997|3177720
it-pontecorvo|IT07|Pontecorvo|41.46|13.67|12|7994|3170286
it-vado-ligure|IT08|Vado Ligure|44.27|8.43|12|7991|3164988
it-collecchio|IT05|Collecchio|44.75|10.22|12|7988|3178416
it-santa-teresa-di-riva|IT15|Santa Teresa di Riva|37.95|15.37|12|7977|2523282
it-cutro|IT03|Cutro|39.03|16.99|12|7977|2524869
it-inzago|IT09|Inzago|45.54|9.48|12|7973|3175491
it-montecorvino-rovella|IT04|Montecorvino Rovella|40.69|14.98|12|7972|3172963
it-selvazzano-dentro|IT20|Selvazzano Dentro|45.39|11.79|12|7962|3166766
it-cavallino|IT13|Cavallino|40.31|18.2|12|7959|3179323
it-lesmo|IT09|Lesmo|45.65|9.31|12|7959|6534943
it-casale-sul-sile|IT20|Casale sul Sile|45.6|12.33|12|7951|3180197
it-gambolo|IT09|Gambolò|45.26|8.86|12|7939|3176333
it-acate|IT15|Acate|37.02|14.49|12|7919|2525796
it-pizzo|IT03|Pizzo|38.75|16.19|12|7918|2523762
it-assago|IT09|Assago|45.41|9.13|12|7917|6534466
it-urgnano|IT09|Urgnano|45.6|9.69|12|7914|3165031
it-ponte-nelle-alpi|IT20|Ponte nelle Alpi|46.18|12.28|12|7913|3170239
it-vaprio-d-adda|IT09|Vaprio d'Adda|45.58|9.52|12|7901|3164723
it-trebaseleghe|IT20|Trebaseleghe|45.59|12.04|12|7901|3165286
it-vigliano-biellese|IT12|Vigliano Biellese|45.56|8.11|12|7898|3164368
it-novoli|IT13|Novoli|40.38|18.05|12|7898|3172168
it-farra-di-soligo|IT20|Farra di Soligo|45.91|12.12|12|7892|3177177
it-serra-ricco|IT08|Serra Riccò|44.51|8.94|12|7879|3166656
it-la-maddalena-14|IT14|La Maddalena|39.14|9.01|12|7877|2524463
it-iesolo|IT20|Iesolo|45.53|12.64|12|7875|3175627
it-bosa|IT14|Bosa|40.3|8.5|12|7874|3181706
it-ponte-cingoli|IT09|Ponte Cingoli|45.6|10.11|12|7872|8948753
it-poggio-a-caiano|IT16|Poggio A Caiano|43.81|11.05|12|7863|3170487
pl-trzemeszno|PL86|Trzemeszno|52.56|17.82|12|7840|3083077
pl-poddebice|PL74|Poddębice|51.89|18.96|12|7840|3088710
pl-brzozow|PL80|Brzozów|49.7|22.02|12|7836|775086
it-tortoli|IT14|Tortolì|39.93|9.66|12|7830|2522890
pl-witkowo|PL86|Witkowo|52.44|17.77|12|7825|3081826
it-naro|IT15|Naro|37.29|13.79|12|7816|2524022
it-montecorvino-pugliano|IT04|Montecorvino Pugliano|40.68|14.94|12|7811|6534801
it-sferracavallo|IT15|Sferracavallo|38.2|13.28|12|7800|2523130
it-militello-in-val-di-catania|IT15|Militello in Val di Catania|37.28|14.79|12|7798|2524145
it-sarmeola|IT20|Sarmeola|45.42|11.82|12|7797|3167120
it-salemi|IT15|Salemi|37.82|12.81|12|7788|2523557
it-tombolo|IT20|Tombolo|45.64|11.82|12|7787|3165576
it-san-giovanni-gemini|IT15|San Giovanni Gemini|37.63|13.64|12|7774|2523462
it-lomazzo|IT09|Lomazzo|45.7|9.03|12|7772|3174621
it-ozieri|IT14|Ozieri|40.59|9|12|7764|3171760
it-sant-egidio-alla-vibrata|IT01|Sant'Egidio alla Vibrata|42.82|13.72|12|7753|3167347
it-candelo|IT12|Candelo|45.54|8.11|12|7750|3180871
it-sanluri|IT14|Sanluri|39.56|8.9|12|7745|2523434
it-marina-di-schiavonea|IT03|Marina di Schiavonea|39.65|16.53|12|7743|2524258
pl-pniewy|PL86|Pniewy|52.51|16.26|12|7738|3088759
it-peschiera-del-garda|IT20|Peschiera del Garda|45.44|10.69|12|7733|3171152
it-piattoni-villa-sant-antonio|IT10|Piattoni-Villa Sant'Antonio|42.87|13.71|12|7733|8948754
it-marina-di-cerveteri|IT07|Marina di Cerveteri|41.98|12.05|12|7720|6693938
it-santa-maria-degli-angeli|IT18|Santa Maria degli Angeli|43.06|12.57|12|7719|3167559
it-capriate-san-gervasio|IT09|Capriate San Gervasio|45.61|9.53|12|7714|3180626
it-cabras|IT14|Cabras|39.93|8.53|12|7695|2525478
pl-barcin|PL73|Barcin|52.87|17.95|12|7682|3103856
it-albano-sant-alessandro|IT09|Albano Sant'Alessandro|45.69|9.77|12|7678|3183355
it-sant-agnello|IT04|Sant'Agnello|40.63|14.4|12|7674|3167632
it-santa-croce-camerina|IT15|Santa Croce Camerina|36.83|14.53|12|7668|2523362
it-castegnato|IT09|Castegnato|45.56|10.11|12|7664|3179744
it-bagnolo-in-piano|IT05|Bagnolo in Piano|44.76|10.67|12|7663|3182501
it-mori|IT17|Mori|45.85|10.98|12|7660|3172598
it-forte-dei-marmi|IT16|Forte dei Marmi|43.96|10.17|12|7656|3176674
it-cornedo-vicentino|IT20|Cornedo Vicentino|45.62|11.33|12|7654|3178072
it-musile-di-piave|IT20|Musile di Piave|45.62|12.54|12|7652|3172422
it-arcisate|IT09|Arcisate|45.86|8.87|12|7645|6534244
it-verdellino|IT09|Verdellino|45.6|9.61|12|7641|6534524
it-striano|IT04|Striano|40.82|14.58|12|7639|3166096
it-agira|IT15|Agira|37.66|14.52|12|7627|2525767
it-brembate-di-sopra|IT09|Brembate di Sopra|45.72|9.58|12|7627|6535775
it-sovico|IT09|Sovico|45.65|9.26|12|7624|6535152
it-motta-visconti|IT09|Motta Visconti|45.29|8.99|12|7601|3172502
it-meta|IT04|Meta|40.64|14.42|12|7598|3173524
it-porto-potenza-picena|IT10|Porto Potenza Picena|43.36|13.7|12|7596|3170076
it-terno-d-isola|IT09|Terno d'Isola|45.69|9.53|12|7596|6535184
it-mestrino|IT20|Mestrino|45.44|11.76|12|7593|3173528
pl-olsztynek|PL85|Olsztynek|53.58|20.28|12|7591|763165
it-noventa-vicentina|IT20|Noventa Vicentina|45.29|11.55|12|7588|3172173
it-curno|IT09|Curno|45.69|9.61|12|7575|3177672
it-rossano-veneto|IT20|Rossano Veneto|45.7|11.8|12|7572|3168913
it-sant-egidio-del-monte-albino|IT04|Sant'Egidio del Monte Albino|40.74|14.59|12|7564|6534271
it-lazzate|IT09|Lazzate|45.67|9.08|12|7560|6534942
it-recale|IT04|Recale|41.06|14.3|12|7553|3169541
it-rovellasca|IT09|Rovellasca|45.67|9.05|12|7539|3168870
it-castel-bolognese|IT05|Castel Bolognese|44.32|11.8|12|7537|3179735
it-bondeno|IT05|Bondeno|44.89|11.42|12|7519|3181891
it-bovalino|IT03|Bovalino|38.15|16.17|12|7514|2525513
it-caorle|IT20|Caorle|45.6|12.88|12|7511|3180749
it-none|IT12|None|44.94|7.54|12|7507|3172215
it-rodengo-saiano|IT09|Rodengo-Saiano|45.6|10.11|12|7507|6534749
pl-mszana-dolna|PL77|Mszana Dolna|49.67|20.08|12|7500|764276
it-lacchiarella|IT09|Lacchiarella|45.32|9.14|12|7500|3175337
it-villa-guardia|IT09|Villa Guardia|45.78|9.02|12|7483|3164227
pl-tluszcz|PL78|Tłuszcz|52.43|21.44|12|7482|756919
it-lendinara|IT20|Lendinara|45.08|11.6|12|7475|3174896
it-locorotondo|IT13|Locorotondo|40.76|17.32|12|7471|3174641
it-bovezzo|IT09|Bovezzo|45.59|10.24|12|7469|3181647
it-castelbuono|IT15|Castelbuono|37.93|14.09|12|7458|2525103
it-valguarnera-caropepe|IT15|Valguarnera Caropepe|37.5|14.39|12|7453|2522805
it-casalgrande|IT05|Casalgrande|44.58|10.74|12|7451|3180191
it-salzano|IT20|Salzano|45.52|12.1|12|7450|3168601
pl-nasielsk|PL78|Nasielsk|52.59|20.81|12|7445|764100
it-mozzo|IT09|Mozzo|45.7|9.61|12|7444|6534497
it-portomaggiore|IT05|Portomaggiore|44.7|11.81|12|7440|3170082
it-villongo|IT09|Villongo|45.67|9.93|12|7436|3164092
it-montalbano-jonico|IT02|Montalbano Jonico|40.29|16.57|12|7427|3173098
it-vedano-al-lambro|IT09|Vedano al Lambro|45.61|9.27|12|7426|6535153
it-verdello|IT09|Verdello|45.6|9.63|12|7405|3164557
it-castelnovo-di-sotto|IT05|Castelnovo di Sotto|44.81|10.57|12|7401|3179547
it-origgio|IT09|Origgio|45.6|9.02|12|7399|3171955
pl-chojna|PL87|Chojna|52.96|14.43|12|7398|3101675
it-cabiate|IT09|Cabiate|45.67|9.17|12|7395|6535748
it-mercogliano|IT04|Mercogliano|40.92|14.74|12|7392|3173555
it-basiglio|IT09|Basiglio|45.36|9.16|12|7390|6534245
it-flero|IT09|Flero|45.48|10.18|12|7389|3176907
it-portico-di-caserta|IT04|Portico di Caserta|41.06|14.28|12|7381|3170115
it-avella|IT04|Avella|40.96|14.6|12|7372|3182651
it-fiesso|IT20|Fiesso|45.42|12.03|12|7372|8948755
it-mareno-di-piave|IT20|Mareno di Piave|45.85|12.34|12|7369|3218582
it-cerese|IT09|Cerese|45.12|10.79|12|7368|3179097
it-monticello-conte-otto|IT20|Monticello Conte Otto|45.6|11.57|12|7361|3172682
it-casteltermini|IT15|Casteltermini|37.54|13.65|12|7350|2525084
it-agerola|IT04|Agerola|40.64|14.54|12|7348|3183446
it-inveruno|IT09|Inveruno|45.51|8.85|12|7342|3175494
it-canalicchio|IT15|Canalicchio|37.54|15.1|11|7329|8948756
pl-bialobrzegi|PL78|Białobrzegi|51.65|20.95|11|7328|776114
pl-miasteczko-slaskie|PL83|Miasteczko Śląskie|50.5|18.94|11|7327|3092082
it-torregrotta|IT15|Torregrotta|38.2|15.35|11|7324|2522908
it-carignano|IT12|Carignano|44.91|7.67|11|7322|3180511
pl-barczewo|PL85|Barczewo|53.83|20.69|11|7315|776384
it-fermignano|IT10|Fermignano|43.69|12.65|11|7309|3177100
it-cagnano-varano|IT13|Cagnano Varano|41.83|15.77|11|7309|3181274
it-airola|IT04|Airola|41.06|14.56|11|7305|3183378
it-borgo-a-buggiano|IT16|Borgo a Buggiano|43.88|10.73|11|7302|3181819
it-mappano|IT12|Mappano|45.15|7.71|11|7292|11611008
it-vico-del-gargano|IT13|Vico del Gargano|41.9|15.96|11|7284|3164409
it-turbigo|IT09|Turbigo|45.53|8.74|11|7268|3165100
it-oliena|IT14|Oliena|40.28|9.4|11|7264|3172059
it-vanzago|IT09|Vanzago|45.53|8.99|11|7262|3164727
it-sommacampagna|IT20|Sommacampagna|45.41|10.84|11|7258|3166410
it-pianillo|IT04|Pianillo|40.63|14.55|11|7253|3170962
it-pandino|IT09|Pandino|45.41|9.55|11|7253|3171529
it-marnate|IT09|Marnate|45.63|8.91|11|7252|3173888
it-zanica|IT09|Zanica|45.64|9.69|11|7242|3163911
it-motta-di-livenza|IT20|Motta di Livenza|45.78|12.6|11|7242|3172508
it-caccamo|IT15|Caccamo|37.93|13.67|11|7241|2525476
it-chiavenna|IT09|Chiavenna|46.32|9.4|11|7239|3178829
it-tuscania|IT07|Tuscania|42.42|11.87|11|7226|3165083
pl-gniewkowo|PL73|Gniewkowo|52.89|18.41|11|7224|3099120
it-martellago|IT20|Martellago|45.54|12.16|11|7224|3173852
it-solarino|IT15|Solarino|37.1|15.12|11|7220|2523066
it-castel-di-lama|IT10|Castel di Lama|42.86|13.72|11|7216|6534675
it-castellamonte|IT12|Castellamonte|45.38|7.71|11|7215|3179659
it-loreto|IT10|Loreto|43.44|13.61|11|7212|3174567
it-ronciglione|IT07|Ronciglione|42.29|12.21|11|7211|3169012
pl-losice|PL78|Łosice|52.21|22.72|11|7207|765976
it-calimera|IT13|Calimera|40.25|18.28|11|7207|3181189
pl-kornik|PL86|Kórnik|52.25|17.09|11|7206|3095194
it-colico-piano|IT09|Colico Piano|46.13|9.38|11|7204|3178451
it-montella|IT04|Montella|40.84|15.02|11|7199|6535638
it-palagianello|IT13|Palagianello|40.61|16.98|11|7195|3171665
it-castello-di-cisterna|IT04|Castello di Cisterna|40.92|14.41|11|7187|6535296
pl-zbaszyn|PL86|Zbąszyń|52.25|15.93|11|7185|3080495
it-campagnano-di-roma|IT07|Campagnano di Roma|42.14|12.37|11|7179|3181061
it-sparanise|IT04|Sparanise|41.19|14.1|11|7175|3166301
it-lodi-vecchio|IT09|Lodi Vecchio|45.3|9.42|11|7170|3174636
it-melissano|IT13|Melissano|39.97|18.12|11|7169|2524184
it-decimomannu|IT14|Decimomannu|39.31|8.97|11|7168|2524865
it-maerne|IT20|Maerne|45.52|12.15|11|7168|3174308
pl-lazy|PL83|Łazy|50.43|19.39|11|7166|3093768
it-carnate|IT09|Carnate|45.65|9.38|11|7164|3180483
it-san-sperate|IT14|San Sperate|39.36|9.01|11|7158|2523255
it-san-felice-sul-panaro|IT05|San Felice sul Panaro|44.84|11.14|11|7156|3168389
it-rivolta-d-adda|IT09|Rivolta d'Adda|45.47|9.51|11|7154|3169228
it-tavarnelle-val-di-pesa|IT16|Tavarnelle Val di Pesa|43.56|11.17|11|7153|6534685
it-sorbolo|IT05|Sorbolo|44.85|10.44|11|7137|3166374
it-azzano-san-paolo|IT09|Azzano San Paolo|45.66|9.67|11|7131|6535157
pl-tuszyn|PL74|Tuszyn|51.61|19.53|11|7124|3082945
it-castiglione-olona|IT09|Castiglione Olona|45.75|8.87|11|7119|3179407
pl-raszyn|PL78|Raszyn|52.16|20.92|11|7109|760607
it-colorno|IT05|Colorno|44.93|10.37|11|7106|3178263
it-caerano-di-san-marco|IT20|Caerano di San Marco|45.78|12|11|7106|3181284
it-binasco|IT09|Binasco|45.33|9.09|11|7102|3182027
it-isola-delle-femmine|IT15|Isola delle Femmine|38.19|13.25|11|7100|2524494
pl-sedziszow-malopolski|PL80|Sędziszów Małopolski|50.07|21.7|11|7096|759504
it-boves|IT12|Boves|44.33|7.55|11|7089|3181648
it-altofonte|IT15|Altofonte|38.04|13.29|11|7087|2525729
it-cimitile|IT04|Cimitile|40.94|14.53|11|7084|3178683
it-racalmuto|IT15|Racalmuto|37.4|13.73|11|7083|2523659
it-san-stino-di-livenza|IT20|San Stino di Livenza|45.73|12.69|11|7080|3167239
it-gravellona-toce|IT12|Gravellona Toce|45.93|8.43|11|7077|3175864
it-curti|IT04|Curti|41.08|14.28|11|7073|6535628
pl-sierakowice|PL82|Sierakowice|54.35|17.89|11|7068|3085970
pl-zarow|PL72|Żarów|50.94|16.49|11|7065|3080652
pl-bolszewo|PL82|Bolszewo|54.62|18.18|11|7064|3102961
it-argenta|IT05|Argenta|44.61|11.84|11|7064|3182878
it-nicolosi|IT15|Nicolosi|37.62|15.03|11|7061|2524010
it-bonate-sopra|IT09|Bonate Sopra|45.68|9.56|11|7060|3181896
pl-luzino|PL82|Luzino|54.57|18.11|11|7056|3092643
it-santa-lucia|IT07|Santa Lucia|41.98|12.66|11|7053|8616976
it-pratola-peligna|IT01|Pratola Peligna|42.1|13.87|11|7043|3169908
it-serino|IT04|Serino|40.85|14.87|11|7041|3166702
it-castel-san-giorgio|IT04|Castel San Giorgio|40.78|14.7|11|7038|3179488
it-san-cesario-di-lecce|IT13|San Cesario di Lecce|40.3|18.16|11|7036|3168484
it-cologne|IT09|Cologne|45.58|9.94|11|7032|3178287
it-toscolano-maderno|IT09|Toscolano Maderno|45.64|10.61|11|7025|3165356
it-meldola|IT05|Meldola|44.13|12.06|11|7011|3173635
it-san-giorgio-delle-pertiche|IT20|San Giorgio delle Pertiche|45.54|11.89|11|7009|6535594
it-nogara|IT20|Nogara|45.18|11.06|11|7003|3172235
it-macherio|IT09|Macherio|45.64|9.27|11|6999|6534944
it-renon|IT17|Renon|46.54|11.46|11|6993|6534786
it-soverato-marina|IT03|Soverato Marina|38.68|16.55|11|6990|2523045
it-villa-castelli|IT13|Villa Castelli|40.58|17.47|11|6982|3164282
it-olginate|IT09|Olginate|45.79|9.42|11|6979|3172064
pl-szklarska-poreba|PL72|Szklarska Poręba|50.83|15.52|11|6970|3083677
pl-polanica-zdroj|PL72|Polanica-Zdrój|50.4|16.51|11|6966|3088496
it-asola|IT09|Asola|45.22|10.41|11|6959|3182734
pl-belzyce|PL75|Bełżyce|51.17|22.28|11|6958|776252
it-trino|IT12|Trino|45.2|8.3|11|6953|3165165
it-colombiera-molicciara|IT08|Colombiera-Molicciara|44.09|10.01|11|6945|8948757
pl-skarszewy|PL82|Skarszewy|54.07|18.44|11|6942|3085826
it-badia-polesine|IT20|Badia Polesine|45.1|11.49|11|6940|3182576
it-sommatino|IT15|Sommatino|37.33|14|11|6934|2523056
pl-czaplinek|PL87|Czaplinek|53.56|16.23|11|6933|3101204
it-pino-torinese|IT12|Pino Torinese|45.04|7.78|11|6930|6534250
it-appiano-gentile|IT09|Appiano Gentile|45.73|8.98|11|6926|3182965
pl-lodygowice|PL83|Łodygowice|49.73|19.14|11|6925|3093136
it-vigasio|IT20|Vigasio|45.32|10.94|11|6918|3164381
pl-sobotka|PL72|Sobótka|50.9|16.74|11|6906|3085252
pl-slawkow|PL83|Sławków|50.3|19.39|11|6901|3085616
it-vallo-della-lucania|IT04|Vallo della Lucania|40.23|15.27|11|6899|3164794
pl-gluszyca|PL72|Głuszyca|50.69|16.37|11|6897|3099146
it-san-colombano-al-lambro|IT09|San Colombano al Lambro|45.18|9.49|11|6896|3168463
pl-rakszawa|PL80|Rakszawa|50.16|22.24|11|6894|760632
it-canicattini-bagni|IT15|Canicattini Bagni|37.03|15.06|11|6893|2525404
pl-gryfow-slaski|PL72|Gryfów Śląski|51.03|15.42|11|6890|3098199
it-san-pietro-clarenza|IT15|San Pietro Clarenza|37.57|15.02|11|6886|6535327
it-latina-scalo|IT07|Latina Scalo|41.53|12.95|11|6883|8426434
it-viagrande|IT15|Viagrande|37.61|15.1|11|6880|2522777
it-belvedere-20|IT20|Belvedere|45.69|11.77|11|6878|8948758
it-carinaro|IT04|Carinaro|40.98|14.22|11|6875|6535626
it-volterra|IT16|Volterra|43.4|10.86|11|6864|3163962
it-cavenago-di-brianza|IT09|Cavenago di Brianza|45.58|9.41|11|6859|3179279
it-sennori|IT14|Sennori|40.79|8.59|11|6855|3166729
it-gaggiano|IT09|Gaggiano|45.4|9.03|11|6851|3176436
it-taglio-di-po|IT20|Taglio di Po|45|12.21|11|6848|3165981
pl-twardogora|PL72|Twardogóra|51.36|17.47|11|6840|3082938
it-san-donaci|IT13|San Donaci|40.45|17.92|11|6840|3168430
it-uta|IT14|Uta|39.29|8.95|11|6831|2522816
pl-niemodlin|PL79|Niemodlin|50.64|17.62|11|6828|3090951
it-valderice|IT15|Valderice|38.04|12.62|11|6827|6534274
it-barlassina|IT09|Barlassina|45.66|9.13|11|6826|3182341
it-rignano-flaminio|IT07|Rignano Flaminio|42.21|12.48|11|6822|3169395
pl-witnica|PL76|Witnica|52.67|14.9|11|6821|3081818
it-roccarainola|IT04|Roccarainola|40.97|14.54|11|6821|3169147
it-monte-porzio-catone|IT07|Monte Porzio Catone|41.82|12.71|11|6821|3172797
it-vedano-olona|IT09|Vedano Olona|45.78|8.89|11|6820|3164657
it-sirmione|IT09|Sirmione|45.5|10.61|11|6818|3166499
it-bellusco|IT09|Bellusco|45.62|9.42|11|6817|6534468
it-legnaro|IT20|Legnaro|45.34|11.96|11|6813|3174920
it-regalbuto|IT15|Regalbuto|37.65|14.64|11|6811|2523632
it-santa-maria-di-licodia|IT15|Santa Maria di Licodia|37.62|14.89|11|6810|2523320
it-fossombrone|IT10|Fossombrone|43.69|12.81|11|6808|3176630
it-staranzano|IT06|Staranzano|45.8|13.5|11|6803|3166193
it-giardini-naxos|IT15|Giardini-Naxos|37.83|15.27|11|6802|2524622
pl-opatow|PL84|Opatów|50.8|21.43|11|6799|763121
it-pietraperzia|IT15|Pietraperzia|37.42|14.14|11|6798|2523784
it-avetrana|IT13|Avetrana|40.35|17.73|11|6797|3182637
it-quinto-di-treviso|IT20|Quinto di Treviso|45.64|12.17|11|6796|3169663
it-solesino|IT20|Solesino|45.18|11.75|11|6794|3166429
it-marina-di-pisa-tirrenia-calambrone|IT16|Marina di Pisa-Tirrenia-Calambrone|43.63|10.29|11|6790|3165639
it-cernobbio|IT09|Cernobbio|45.84|9.07|11|6790|3179067
it-riano|IT07|Riano|42.09|12.51|11|6784|3169443
pl-sedziszow|PL84|Sędziszów|50.57|20.06|11|6771|759507
pl-rudnik-nad-sanem|PL80|Rudnik nad Sanem|50.44|22.25|11|6770|760055
it-capri|IT04|Capri|40.55|14.24|11|6770|3180630
it-grado|IT06|Grado|45.68|13.4|11|6767|3175960
it-andora|IT08|Andora|43.96|8.14|11|6767|6534432
it-andreotta|IT03|Andreotta|39.31|16.22|11|6763|8948760
it-petrosino|IT15|Petrosino|37.71|12.5|11|6761|2523816
pl-gniew|PL82|Gniew|53.84|18.82|11|6759|3099127
it-mezzolombardo|IT17|Mezzolombardo|46.21|11.1|11|6754|3173480
it-reggiolo|IT05|Reggiolo|44.92|10.81|11|6753|3169523
it-codigoro|IT05|Codigoro|44.83|12.11|11|6752|3178505
it-priula-colfosco|IT20|Priula-Colfosco|45.82|12.26|11|6743|8378869
it-carosino|IT13|Carosino|40.47|17.4|11|6742|3180466
pl-pilawa-gorna|PL72|Piława Górna|50.68|16.74|11|6736|3089025
it-pregnana-milanese|IT09|Pregnana Milanese|45.52|9.01|11|6736|6535772
it-porcari|IT16|Porcari|43.84|10.62|11|6732|3170163
pl-pajeczno|PL74|Pajęczno|51.14|19|11|6731|3089553
it-galliera-veneta|IT20|Galliera Veneta|45.67|11.82|11|6729|3176373
it-fregene|IT07|Fregene|41.85|12.2|11|6727|3176544
it-san-giorgio-su-legnano|IT09|San Giorgio Su Legnano|45.57|8.91|11|6725|6535150
pl-jaworze|PL83|Jaworze|49.79|18.95|11|6723|3097339
it-sapri|IT04|Sapri|40.07|15.63|11|6716|3167152
pl-klodawa|PL86|Kłodawa|52.25|18.91|11|6714|3096079
it-verolanuova|IT09|Verolanuova|45.33|10.08|11|6714|3164531
it-segni|IT07|Segni|41.69|13.02|11|6713|3166813
it-casano-dogana-isola|IT08|Casano-Dogana-Isola|44.08|10.03|11|6704|8948761
it-san-daniele-del-friuli|IT06|San Daniele del Friuli|46.16|13.01|11|6700|3168438
it-russi|IT05|Russi|44.38|12.03|11|6697|3168784
it-cellino-san-marco|IT13|Cellino San Marco|40.47|17.96|11|6696|3179190
it-lercara-friddi|IT15|Lercara Friddi|37.75|13.6|11|6687|2524402
it-poirino|IT12|Poirino|44.92|7.84|11|6686|3170408
pl-tuchow|PL77|Tuchów|49.89|21.05|11|6680|756634
pl-kozmin-wielkopolski|PL86|Koźmin Wielkopolski|51.83|17.45|11|6678|3094852
it-preganziol|IT20|Preganziol|45.6|12.24|11|6674|3169869
it-cassolnovo|IT09|Cassolnovo|45.36|8.81|11|6673|3179778
it-casatenovo|IT09|Casatenovo|45.7|9.31|11|6672|3180014
it-mede|IT09|Mede|45.1|8.74|11|6665|3173667
it-villadossola|IT12|Villadossola|46.07|8.27|11|6633|3164253
it-troia|IT13|Troia|41.36|15.32|11|6614|3165141
it-spinazzola|IT13|Spinazzola|40.96|16.09|11|6613|3166253
pl-sianow|PL87|Sianów|54.23|16.29|11|6606|3086134
it-zane|IT20|Zanè|45.72|11.45|11|6600|3163916
it-villasor|IT14|Villasor|39.38|8.94|11|6598|2522725
it-melilli|IT15|Melilli|37.18|15.13|11|6593|2524186
it-borgo-valsugana|IT17|Borgo Valsugana|46.05|11.46|11|6587|3181822
it-roncade|IT20|Roncade|45.62|12.38|11|6585|3169029
it-spino-d-adda|IT09|Spino d'Adda|45.4|9.49|11|6584|3166241
it-sammichele-di-bari|IT13|Sammichele di Bari|40.89|16.95|11|6578|3168583
it-villa-verucchio|IT05|Villa Verucchio|44.01|12.44|11|6576|3164115
it-fara-gera-d-adda|IT09|Fara Gera d'Adda|45.56|9.54|11|6575|3177209
it-sinalunga|IT16|Sinalunga|43.21|11.75|11|6567|3166516
pl-jablonna|PL78|Jabłonna|52.38|20.92|11|6552|770706
it-vitulazio|IT04|Vitulazio|41.16|14.21|11|6550|3164024
it-cesano|IT07|Cesano|42.07|12.34|11|6549|3178974
pl-zmigrod|PL72|Żmigród|51.47|16.91|11|6542|3080058
it-cantagrillo-casalguidi|IT16|Cantagrillo-Casalguidi|43.87|10.91|11|6532|6543990
it-monte-urano|IT10|Monte Urano|43.19|13.66|11|6527|3172720
it-spezzano-albanese|IT03|Spezzano Albanese|39.67|16.31|11|6525|2523025
it-santa-margherita-di-belice|IT15|Santa Margherita di Belice|37.69|13.02|11|6525|2523330
it-carapelle|IT13|Carapelle|41.36|15.69|11|6524|3180588
it-mariglianella|IT04|Mariglianella|40.93|14.44|11|6509|3173946
it-san-zenone-degli-ezzelini|IT20|San Zenone degli Ezzelini|45.78|11.84|11|6506|3167161
it-cerano|IT12|Cerano|45.41|8.78|11|6499|3179137
it-brembate|IT09|Brembate|45.6|9.55|11|6499|3181577
it-dorgali|IT14|Dorgali|40.29|9.59|11|6498|3177513
it-san-felice-circeo|IT07|San Felice Circeo|41.24|13.09|11|6497|3168393
pl-wilkowice|PL83|Wilkowice|49.76|19.09|11|6496|3081942
pl-piechowice|PL72|Piechowice|50.85|15.6|11|6496|3089152
pl-zukowo|PL82|Żukowo|54.34|18.36|11|6494|3079969
it-tropea|IT03|Tropea|38.67|15.9|11|6489|2522847
it-maracalagonis|IT14|Maracalagonis|39.29|9.23|11|6488|2524208
pl-rzepin|PL76|Rzepin|52.35|14.83|11|6488|3086435
pl-przemkow|PL72|Przemków|51.53|15.79|11|6487|3087954
pl-lochow|PL78|Łochów|52.53|21.68|11|6486|766073
it-castrezzato|IT09|Castrezzato|45.51|9.98|11|6486|6535193
it-tarcento|IT06|Tarcento|46.21|13.22|11|6485|3165923
it-scorrano|IT13|Scorrano|40.09|18.3|11|6476|3166872
it-prevalle|IT09|Prevalle|45.55|10.42|11|6476|6534559
it-arconate|IT09|Arconate|45.54|8.85|11|6475|3182906
it-praia-a-mare|IT03|Praia a Mare|39.89|15.78|11|6470|2523687
it-beinasco|IT12|Beinasco|45.02|7.59|11|6469|3182245
it-lanuvio|IT07|Lanuvio|41.67|12.69|11|6467|3175156
it-marotta|IT10|Marotta|43.76|13.15|11|6465|3173877
it-negrar|IT20|Negrar|45.53|10.94|11|6464|3172338
it-ponteranica|IT09|Ponteranica|45.73|9.65|11|6463|6534505
it-gorle|IT09|Gorle|45.7|9.71|11|6441|3175983
it-santa-maria-a-monte|IT16|Santa Maria a Monte|43.71|10.69|11|6438|3167567
it-gradisca-d-isonzo|IT06|Gradisca d'Isonzo|45.89|13.5|11|6431|3175961
it-gangi|IT15|Gangi|37.8|14.2|11|6430|2524661
it-morlupo|IT07|Morlupo|42.15|12.5|11|6424|3172586
it-gonnosfanadiga|IT14|Gonnosfanadiga|39.49|8.66|11|6423|2524587
it-melendugno|IT13|Melendugno|40.27|18.34|11|6415|3173630
it-busnago|IT09|Busnago|45.62|9.46|11|6413|6535147
it-pontinia|IT07|Pontinia|41.41|13.04|11|6407|3170196
it-marcellina|IT07|Marcellina|42.02|12.8|11|6406|3174006
pl-lubawka|PL72|Lubawka|50.7|16|11|6404|3093027
it-villa-di-serio|IT09|Villa di Serio|45.72|9.74|11|6404|3164258
it-lavis|IT17|Lavis|46.14|11.11|11|6404|3174984
it-anacapri|IT04|Anacapri|40.55|14.21|11|6403|3183099
it-olevano-sul-tusciano|IT04|Olevano sul Tusciano|40.66|15.02|11|6399|3172073
it-bibbiena|IT16|Bibbiena|43.7|11.81|11|6394|3182059
it-venegono-superiore|IT09|Venegono Superiore|45.75|8.9|11|6393|3164608
it-spinetta-marengo|IT12|Spinetta Marengo|44.89|8.68|11|6392|3166243
it-cori|IT07|Cori|41.64|12.91|11|6376|3178099
it-abbadia-san-salvatore|IT16|Abbadia San Salvatore|42.88|11.67|11|6364|3183581
it-roccapiemonte|IT04|Roccapiemonte|40.76|14.69|11|6363|3169156
it-magione|IT18|Magione|43.14|12.21|11|6363|3174273
pl-sulkowice|PL77|Sułkowice|49.84|19.8|11|6362|3084194
it-settimo-san-pietro|IT14|Settimo San Pietro|39.29|9.19|11|6361|2523135
it-casteggio|IT09|Casteggio|45.01|9.13|11|6342|3179745
it-sandrigo|IT20|Sandrigo|45.66|11.59|11|6333|3168407
pl-sulejow|PL74|Sulejów|51.35|19.89|11|6332|3084230
it-buia|IT06|Buia|46.21|13.12|11|6327|3181424
it-vecchiano-nodica|IT16|Vecchiano-Nodica|43.78|10.38|11|6324|3164663
pl-goczalkowice-zdroj|PL83|Goczałkowice Zdrój|49.94|18.97|11|6321|3099095
it-morciano-di-romagna|IT05|Morciano di Romagna|43.91|12.65|11|6321|3172614
pl-koniecpol|PL83|Koniecpol|50.77|19.69|11|6318|3095330
it-montale|IT16|Montale|43.93|11.02|11|6316|3173093
it-olgiate-molgora|IT09|Olgiate Molgora|45.73|9.4|11|6311|3180789
it-tencarola|IT20|Tencarola|45.39|11.81|11|6308|3165824
it-valdobbiadene|IT20|Valdobbiadene|45.9|11.98|11|6307|3164931
it-ciaculli|IT15|Ciaculli|38.08|13.41|11|6307|8948762
pl-kietrz|PL79|Kietrz|50.08|18|11|6306|3096240
it-marineo|IT15|Marineo|37.95|13.42|11|6305|2524255
pl-krzyz-wielkopolski|PL86|Krzyż Wielkopolski|52.88|16.01|11|6300|3094408
it-san-marco-evangelista|IT04|San Marco Evangelista|41.04|14.34|11|6296|3168076
it-carmignano-di-brenta|IT20|Carmignano di Brenta|45.63|11.71|11|6295|3180491
it-casapesenna|IT04|Casapesenna|40.99|14.14|11|6295|6535632
it-calderara-di-reno|IT05|Calderara di Reno|44.56|11.27|11|6287|3181212
it-corte-franca|IT09|Corte Franca|45.63|9.99|11|6282|3177983
it-vigodarzere|IT20|Vigodarzere|45.46|11.89|11|6278|3164332
it-borgetto|IT15|Borgetto|38.05|13.14|11|6272|2525526
pl-ksawerow|PL74|Ksawerów|51.68|19.4|11|6269|3094370
pl-mszczonow|PL78|Mszczonów|51.97|20.52|11|6267|764269
it-belvedere|IT15|Belvedere|37.09|15.21|11|6263|2525566
pl-nowa-sarzyna|PL80|Nowa Sarzyna|50.32|22.34|11|6255|763765
it-trissino|IT20|Trissino|45.56|11.38|11|6255|3165157
it-pieve-di-cento|IT05|Pieve di Cento|44.71|11.31|11|6254|3170752
it-senise|IT02|Senise|40.15|16.29|11|6243|3166737
it-vill-albese|IT09|Vill'Albese|45.8|9.19|11|6242|8948763
it-sala|IT04|Sala|40.86|14.87|11|6237|8948764
it-bonate-sotto|IT09|Bonate Sotto|45.67|9.56|11|6236|6534958
it-campogalliano|IT05|Campogalliano|44.69|10.85|11|6234|3180970
it-grumello-del-monte|IT09|Grumello del Monte|45.64|9.88|11|6233|3175752
it-caneva|IT06|Caneva|45.97|12.45|11|6224|3180844
it-castelcovati|IT09|Castelcovati|45.5|9.95|11|6224|6534975
pl-dzialoszyn|PL74|Działoszyn|51.12|18.87|11|6222|3099923
pl-wolczyn|PL79|Wołczyn|51.02|18.05|11|6221|3081488
it-san-giorgio-di-nogaro|IT06|San Giorgio di Nogaro|45.83|13.21|11|6219|3168302
it-san-casciano-in-val-di-pesa|IT16|San Casciano in Val di Pesa|43.66|11.18|11|6216|3168498
it-foiano-della-chiana|IT16|Foiano della Chiana|43.25|11.82|11|6215|3176860
it-monte-san-giusto|IT10|Monte San Giusto|43.24|13.59|11|6213|3172756
it-belgioioso|IT09|Belgioioso|45.16|9.31|11|6209|3182237
it-villa-d-alme|IT09|Villa d'Almè|45.75|9.62|11|6208|3164270
it-scanzo-rosciate|IT09|Scanzo-Rosciate|45.71|9.74|11|6207|6534214
it-tortoreto-lido|IT01|Tortoreto Lido|42.8|13.94|11|6203|6589958
it-serra-san-bruno|IT03|Serra San Bruno|38.57|16.33|11|6202|2523146
pl-zawoja|PL77|Zawoja|49.64|19.54|11|6200|3080508
it-stra|IT20|Stra|45.41|12.01|11|6200|3166122
it-arzachena|IT14|Arzachena|41.08|9.39|11|6199|3182769
pl-stronie-slaskie|PL72|Stronie Śląskie|50.3|16.87|11|6192|3084515
it-villaseta|IT15|Villaseta|37.3|13.56|11|6192|8449991
pl-przysucha|PL78|Przysucha|51.36|20.63|11|6188|761008
it-nepi|IT07|Nepi|42.24|12.34|11|6186|3172322
it-caldaro-sulla-strada-del-vino|IT17|Caldaro sulla Strada del Vino|46.41|11.25|11|6183|3181215
it-belvedere-marittimo|IT03|Belvedere Marittimo|39.62|15.86|11|6182|2525567
it-domusnovas|IT14|Domusnovas|39.32|8.65|11|6178|2524841
it-san-vincenzo|IT16|San Vincenzo|43.09|10.54|11|6178|3167207
it-fusignano|IT05|Fusignano|44.47|11.96|11|6178|3176467
it-collepasso|IT13|Collepasso|40.07|18.16|11|6178|3178360
it-sarnico|IT09|Sarnico|45.67|9.96|11|6177|3167117
it-torbole-casaglia|IT09|Torbole Casaglia|45.51|10.12|11|6174|3165542
pl-dobczyce|PL77|Dobczyce|49.88|20.09|11|6171|773176
it-levico-terme|IT17|Levico Terme|46.01|11.3|11|6171|3174784
it-pianiga|IT20|Pianiga|45.46|12.01|11|6169|3170963
it-chianciano-terme|IT16|Chianciano Terme|43.04|11.81|10|6162|3178874
it-cadelbosco-di-sopra|IT05|Cadelbosco di Sopra|44.77|10.6|10|6162|3181311
it-mesoraca|IT03|Mesoraca|39.08|16.79|10|6158|2524172
it-albiate|IT09|Albiate|45.66|9.25|10|6158|3183321
it-ara-nova|IT07|Ara Nova|41.93|12.24|10|6158|6694861
it-lucrezia|IT10|Lucrezia|43.77|12.94|10|6154|3174508
it-villatora|IT20|Villatora|45.39|11.97|10|6154|8948765
it-pontoglio|IT09|Pontoglio|45.57|9.85|10|6153|6535202
it-fabbrico|IT05|Fabbrico|44.87|10.81|10|6149|3177317
pl-proszowice|PL77|Proszowice|50.19|20.29|10|6146|761258
it-villa-cortese|IT09|Villa Cortese|45.57|8.89|10|6145|3164274
it-trasacco|IT01|Trasacco|41.96|13.53|10|6144|3165314
pl-ladek-zdroj|PL72|Lądek-Zdrój|50.34|16.88|10|6140|3094016
it-zelo-buon-persico|IT09|Zelo Buon Persico|45.41|9.43|10|6140|3163894
it-pontasserchio|IT16|Pontasserchio|43.78|10.42|10|6132|8948766
it-bazzano|IT05|Bazzano|44.5|11.09|10|6131|3182260
it-sant-angelo-di-piove-di-sacco|IT20|Sant'Angelo di Piove di Sacco|45.32|12.01|10|6128|3167448
it-manziana|IT07|Manziana|42.13|12.13|10|6125|3174043
it-san-pietro-in-cariano|IT20|San Pietro in Cariano|45.52|10.89|10|6119|6534260
it-sasso-marconi|IT05|Sasso Marconi|44.4|11.25|10|6115|3167062
it-lizzanello|IT13|Lizzanello|40.3|18.22|10|6115|3174654
it-povegliano-veronese|IT20|Povegliano Veronese|45.35|10.88|10|6113|3170019
it-cadorago-caslino-al-piano|IT09|Cadorago-Caslino al Piano|45.73|9.04|10|6112|6534413
it-veggia-villalunga|IT05|Veggia-Villalunga|44.56|10.76|10|6110|8948767
pl-nowe|PL73|Nowe|53.65|18.73|10|6104|3090660
pl-buk|PL86|Buk|52.36|16.52|10|6102|3102138
pl-korczyna|PL80|Korczyna|49.72|21.81|10|6100|768136
it-san-martino-in-rio|IT05|San Martino in Rio|44.73|10.78|10|6093|3168007
pl-sierakow|PL86|Sieraków|52.65|16.08|10|6090|3085974
it-dossobuono|IT20|Dossobuono|45.39|10.91|10|6087|3177497
it-fontaniva|IT20|Fontaniva|45.64|11.75|10|6081|3176797
pl-gogolin|PL79|Gogolin|50.49|18.02|10|6077|3099048
it-silea|IT20|Silea|45.65|12.3|10|6077|3166532
it-camucia-monsigliolo|IT16|Camucia-Monsigliolo|43.26|11.97|10|6074|3180902
it-san-vitaliano|IT04|San Vitaliano|40.92|14.47|10|6072|6535297
pl-wielen|PL86|Wieleń|52.89|16.17|10|6067|3082319
pl-dynow|PL80|Dynów|49.82|22.23|10|6065|772772
it-venegono-inferiore|IT09|Venegono Inferiore|45.74|8.9|10|6065|3164609
it-quinzano-d-oglio|IT09|Quinzano d'Oglio|45.31|10.01|10|6062|3169660
it-quadrivio|IT04|Quadrivio|40.62|15.1|10|6061|8948768
it-marotta-10|IT10|Marotta|43.8|13.09|10|6060|9036385
pl-dabrowa-bialostocka|PL81|Dąbrowa Białostocka|53.65|23.35|10|6044|773593
it-palombara-sabina|IT07|Palombara Sabina|42.07|12.77|10|6044|3171558
it-castel-madama|IT07|Castel Madama|41.97|12.87|10|6037|3179561
it-borgoricco|IT20|Borgoricco|45.54|11.94|10|6036|3181762
pl-czarne|PL82|Czarne|53.68|16.94|10|6035|3101161
it-rovello-porro|IT09|Rovello Porro|45.65|9.04|10|6035|3168868
it-san-vendemiano-fossamerlo|IT20|San Vendemiano-Fossamerlo|45.89|12.33|10|6034|3176640
pl-szczawnica|PL77|Szczawnica|49.42|20.48|10|6032|757461
it-subiaco|IT07|Subiaco|41.93|13.09|10|6025|3166052
it-vallecrosia|IT08|Vallecrosia|43.79|7.64|10|6024|3164862
it-pisticci|IT02|Pisticci|40.39|16.56|10|6019|3170622
it-bojano|IT11|Bojano|41.49|14.47|10|6014|3181939
it-ferno|IT09|Ferno|45.61|8.76|10|6008|3177098
it-roccella-ionica|IT03|Roccella Ionica|38.32|16.4|10|6004|2523595
it-crescentino|IT12|Crescentino|45.2|8.09|10|6003|3177833
pl-terespol|PL75|Terespol|52.08|23.62|10|6000|756938
pl-lewin-brzeski|PL79|Lewin Brzeski|50.75|17.62|10|6000|3093501
pl-orzysz|PL85|Orzysz|53.81|21.95|10|5998|763028
it-robbio|IT09|Robbio|45.29|8.59|10|5995|3169212
pl-grybow|PL77|Grybów|49.62|20.95|10|5994|771313
pl-biale-blota|PL73|Białe Błota|53.1|17.92|10|5989|3103588
it-cinque-frondi|IT03|Cinque Frondi|38.42|16.08|10|5988|2524985
it-penne|IT01|Penne|42.45|13.93|10|5985|3171247
it-terranuova-bracciolini|IT16|Terranuova Bracciolini|43.55|11.58|10|5983|3165751
it-robbiate|IT09|Robbiate|45.69|9.44|10|5969|3169213
it-vizzini|IT15|Vizzini|37.16|14.76|10|5967|2522709
it-san-michele|IT17|San Michele|46.45|11.26|10|5967|3182966
it-lavagno|IT20|Lavagno|45.44|11.13|10|5964|6534600
it-cogoleto|IT08|Cogoleto|44.39|8.65|10|5955|3178479
it-lesina|IT13|Lesina|41.86|15.35|10|5954|3174833
pl-wiecbork|PL73|Więcbork|53.35|17.49|10|5953|3082364
pl-strzelno|PL73|Strzelno|52.63|18.17|10|5951|3084396
it-ceparana-carpena|IT08|Ceparana-Carpena|44.17|9.88|10|5951|3179149
pl-staporkow|PL84|Stąporków|51.14|20.57|10|5946|758393
it-seano|IT16|Seano|43.83|11.02|10|5944|3166850
it-arcola|IT08|Arcola|44.12|9.91|10|5941|3182908
it-albavilla|IT09|Albavilla|45.8|9.19|10|5938|6534462
pl-klucze|PL77|Klucze|50.34|19.56|10|5926|3096002
it-grassobbio|IT09|Grassobbio|45.66|9.73|10|5922|6535170
it-san-michele-salentino|IT13|San Michele Salentino|40.63|17.63|10|5920|3167955
it-brignano-gera-d-adda|IT09|Brignano Gera d'Adda|45.54|9.64|10|5920|3181532
it-capraia-e-limite|IT16|Capraia e Limite|43.75|10.98|10|5920|6534684
it-ranica|IT09|Ranica|45.72|9.71|10|5920|6535785
it-balestrate|IT15|Balestrate|38.05|13.01|10|5916|2525609
it-campofelice-di-roccella|IT15|Campofelice di Roccella|37.99|13.88|10|5914|2525423
it-mandriola-sant-agostino|IT20|Mandriola-Sant'Agostino|45.37|11.85|10|5908|8948769
it-sambuca-di-sicilia|IT15|Sambuca di Sicilia|37.65|13.11|10|5903|2523533
it-cles|IT17|Cles|46.36|11.03|10|5903|3178548
it-podenzano|IT05|Podenzano|44.95|9.68|10|5901|3170537
it-san-paolo-di-civitate|IT13|San Paolo di Civitate|41.74|15.26|10|5898|3167888
it-langhirano|IT05|Langhirano|44.62|10.27|10|5894|3175163
it-arbus|IT14|Arbus|39.53|8.6|10|5892|2525688
it-castel-di-sangro|IT01|Castel di Sangro|41.78|14.11|10|5891|3179703
it-provaglio-d-iseo|IT09|Provaglio d'Iseo|45.64|10.04|10|5885|6534745
it-pimonte|IT04|Pimonte|40.67|14.51|10|5884|3170699
it-quarto-d-altino|IT20|Quarto d'Altino|45.58|12.37|10|5880|3169700
it-girifalco|IT03|Girifalco|38.83|16.43|10|5874|2524600
pl-sejny|PL81|Sejny|54.11|23.35|10|5872|759503
it-fornacette|IT16|Fornacette|43.67|10.59|10|5868|3176718
it-gerbole|IT12|Gerbole|45|7.51|10|5868|8948770
pl-scinawa|PL72|Ścinawa|51.42|16.43|10|5863|3086206
it-poggiardo|IT13|Poggiardo|40.05|18.38|10|5863|3170505
pl-plewiska|PL86|Plewiska|52.37|16.81|10|5861|3088846
pl-szczyrk|PL83|Szczyrk|49.72|19.03|10|5860|3083752
pl-brenna|PL83|Brenna|49.73|18.9|10|5859|3102652
it-urbino|IT10|Urbino|43.73|12.64|10|5858|3165035
it-zuni|IT04|Zuni|41.22|14.13|10|5856|6535740
it-atri|IT01|Atri|42.58|13.99|10|5854|3182697
it-san-giorgio-di-piano|IT05|San Giorgio di Piano|44.65|11.37|10|5850|3168300
it-gioiosa-ionica|IT03|Gioiosa Ionica|38.33|16.3|10|5849|2524605
it-lancusi-penta-bolano|IT04|Lancusi-Penta-Bolano|40.76|14.79|10|5839|8948771
it-zero-branco|IT20|Zero Branco|45.6|12.16|10|5838|3163879
it-lignano-sabbiadoro|IT06|Lignano Sabbiadoro|45.68|13.12|10|5837|3174729
pl-karlino|PL87|Karlino|54.04|15.88|10|5832|3096630
it-villa-di-briano|IT04|Villa di Briano|41|14.16|10|5824|6535630
it-pedemonte|IT08|Pedemonte|44.5|8.93|10|5824|8948772
pl-boguchwala|PL80|Boguchwała|49.98|21.95|10|5823|775717
pl-grudki|PL81|Grudki|53.09|23.67|10|5822|771348
it-montecompatri|IT07|Montecompatri|41.81|12.74|10|5821|3172969
it-pantigliate|IT09|Pantigliate|45.44|9.35|10|5817|3171502
it-vergiate|IT09|Vergiate|45.72|8.7|10|5814|3164548
pl-piensk|PL72|Pieńsk|51.25|15.05|10|5813|3089098
it-orosei|IT14|Orosei|40.38|9.69|10|5807|3171921
it-frescada|IT20|Frescada|45.63|12.24|10|5800|8948773
it-pedrengo|IT09|Pedrengo|45.7|9.73|10|5799|6534499
it-cormons|IT06|Cormons|45.96|13.47|10|5795|3178085
pl-piwniczna-zdroj|PL77|Piwniczna-Zdrój|49.44|20.71|10|5793|762106
it-taormina|IT15|Taormina|37.85|15.29|10|5790|2522975
it-corcolle|IT07|Corcolle|41.9|12.74|10|5788|3178116
it-ghisalba|IT09|Ghisalba|45.59|9.76|10|5786|3176163
it-cambiano|IT12|Cambiano|44.97|7.77|10|5784|3181111
it-pignataro-maggiore|IT04|Pignataro Maggiore|41.19|14.17|10|5783|3170718
it-dosson|IT20|Dosson|45.64|12.25|10|5783|3177496
it-missaglia|IT09|Missaglia|45.71|9.33|10|5781|3173350
it-orbetello|IT16|Orbetello|42.44|11.22|10|5779|3171985
it-fiesso-d-artico|IT20|Fiesso d'Artico|45.42|12.03|10|5779|3218998
it-borgonovo-valtidone|IT05|Borgonovo Valtidone|45.01|9.44|10|5777|3181779
it-avigliano|IT02|Avigliano|40.73|15.72|10|5774|3182633
it-san-donnino|IT16|San Donnino|43.8|11.15|10|5772|8948774
it-poggio-rusco|IT09|Poggio Rusco|44.97|11.1|10|5769|3170441
it-cellole|IT04|Cellole|41.2|13.85|10|5765|3179188
pl-pakosc|PL73|Pakość|52.8|18.09|10|5762|3089547
pl-radziejow|PL73|Radziejów|52.62|18.53|10|5759|3087427
it-offanengo|IT09|Offanengo|45.38|9.74|10|5759|3172107
it-marina-di-gioiosa-ionica|IT03|Marina di Gioiosa Ionica|38.3|16.33|10|5756|2524266
pl-glogowek|PL79|Głogówek|50.35|17.86|10|5755|3099209
it-paliano|IT07|Paliano|41.78|13.08|10|5748|3171603
pl-makow-podhalanski|PL77|Maków Podhalański|49.73|19.68|10|5746|3092517
it-cisternino|IT13|Cisternino|40.74|17.43|10|5746|3178630
it-caldiero|IT20|Caldiero|45.41|11.18|10|5743|6535572
it-caselle|IT20|Caselle|45.41|11.82|10|5742|8948775
it-piazza-del-galdo-sant-angelo|IT04|Piazza del Galdo-Sant'Angelo|40.77|14.72|10|5742|8948776
it-ceprano|IT07|Ceprano|41.55|13.51|10|5740|3179141
it-ca-savio|IT20|Ca' Savio|45.45|12.46|10|5737|8224698
it-genzano-di-lucania|IT02|Genzano di Lucania|40.85|16.03|10|5736|3176204
it-mattinata|IT13|Mattinata|41.71|16.05|10|5727|3173699
pl-lipsko|PL78|Lipsko|51.16|21.65|10|5723|766137
it-pontevico|IT09|Pontevico|45.27|10.09|10|5714|3170208
it-ossi|IT14|Ossi|40.67|8.59|10|5713|3171814
it-crocetta-del-montello|IT20|Crocetta del Montello|45.84|12.03|10|5709|3177773
it-massa-marittima|IT16|Massa Marittima|43.05|10.89|10|5707|3173758
it-petilia-policastro|IT03|Petilia Policastro|39.11|16.78|10|5704|2523825
pl-lesko|PL80|Lesko|49.47|22.33|10|5700|766452
it-cornuda|IT20|Cornuda|45.83|12.01|10|5699|3178039
pl-kazimierza-wielka|PL84|Kazimierza Wielka|50.27|20.49|10|5696|769346
it-casorate-sempione|IT09|Casorate Sempione|45.67|8.75|10|5696|3179808
it-zogno|IT09|Zogno|45.79|9.66|10|5694|3163854
it-roggiano-gravina|IT03|Roggiano Gravina|39.62|16.16|10|5693|2523591
it-lido-adriano|IT05|Lido Adriano|44.42|12.31|10|5693|3215340
it-majano|IT06|Majano|46.19|13.06|10|5690|6535597
it-sommariva-del-bosco|IT12|Sommariva del Bosco|44.77|7.78|10|5685|3166407
it-barberino-di-mugello|IT16|Barberino di Mugello|44|11.24|10|5680|3182390
it-novi-di-modena|IT05|Novi di Modena|44.89|10.9|10|5679|3172172
it-luco-dei-marsi|IT01|Luco dei Marsi|41.96|13.47|10|5675|3174510
it-lanzara|IT04|Lanzara|40.77|14.68|10|5673|8948777
it-serravalle-scrivia|IT12|Serravalle Scrivia|44.72|8.86|10|5672|3166637
it-almenno-san-salvatore|IT09|Almenno San Salvatore|45.75|9.6|10|5670|3183258
it-ciserano|IT09|Ciserano|45.59|9.6|10|5666|3178642
it-volvera|IT12|Volvera|44.95|7.51|10|5660|3163950
it-alme|IT09|Almè|45.74|9.62|10|5660|3183260
it-sumirago|IT09|Sumirago|45.74|8.78|10|5655|3166032
it-piana-degli-albanesi|IT15|Piana degli Albanesi|37.99|13.28|10|5651|2523808
it-ostiglia|IT09|Ostiglia|45.07|11.13|10|5648|3171792
it-cammarata|IT15|Cammarata|37.63|13.63|10|5646|2525433
pl-chelm-slaski|PL83|Chełm Śląski|50.11|19.2|10|5646|3101788
it-serradifalco|IT15|Serradifalco|37.45|13.88|10|5642|2523151
it-cavaria-con-premezzo|IT09|Cavaria Con Premezzo|45.69|8.8|10|5639|3179297
it-filottrano|IT10|Filottrano|43.44|13.35|10|5637|3176988
it-granarolo-dell-emilia-e-viadagola|IT05|Granarolo dell'Emilia e Viadagola|44.55|11.44|10|5633|3163830
pl-jedlicze|PL80|Jedlicze|49.72|21.65|10|5629|770169
it-todi|IT18|Todi|42.78|12.41|10|5620|3165612
it-airali|IT12|Airali|44.82|7.25|10|5619|8948778
it-olevano-romano|IT07|Olevano Romano|41.86|13.04|10|5614|3172074
it-lettere|IT04|Lettere|40.7|14.54|10|5605|6534758
it-gatteo-sant-angelo|IT05|Gatteo-Sant'Angelo|44.11|12.39|10|5603|3215081
pl-steszew|PL86|Stęszew|52.28|16.7|10|5596|3084647
it-susa|IT12|Susa|45.14|7.06|10|5596|3166018
pl-susz|PL85|Susz|53.72|19.34|10|5593|3084143
it-vicopisano|IT16|Vicopisano|43.69|10.58|10|5593|3164396
it-grotte|IT15|Grotte|37.4|13.7|10|5592|2524561
it-sant-agata-bolognese|IT05|Sant'Agata Bolognese|44.66|11.13|10|5591|3167648
it-tricesimo|IT06|Tricesimo|46.16|13.22|10|5590|3165189
it-busca|IT12|Busca|44.52|7.48|10|5588|3181380
pl-szczawno-zdroj|PL72|Szczawno-Zdrój|50.8|16.26|10|5586|3083835
it-brugnera|IT06|Brugnera|45.9|12.54|10|5585|3181492
it-cilavegna|IT09|Cilavegna|45.31|8.74|10|5583|3178698
it-salgareda|IT20|Salgareda|45.71|12.49|10|5574|3168660
it-massa-di-somma|IT04|Massa di Somma|40.85|14.38|10|5573|6535637
it-bibbiano|IT05|Bibbiano|44.66|10.47|10|5571|3182060
it-tavernerio|IT09|Tavernerio|45.8|9.14|10|5569|6535756
it-boltiere|IT09|Boltiere|45.6|9.58|10|5568|6534957
it-carloforte|IT14|Carloforte|39.14|8.3|10|5560|2525348
it-castrocaro-terme-e-terra-del-sole|IT05|Castrocaro Terme e Terra del Sole|44.19|11.96|10|5555|8224091
it-soriano-nel-cimino|IT07|Soriano nel Cimino|42.42|12.23|10|5553|3166357
it-spirano|IT09|Spirano|45.58|9.67|10|5549|3166238
it-guanzate|IT09|Guanzate|45.73|9.02|10|5548|6535125
it-capena|IT07|Capena|42.14|12.55|10|5542|3180725
it-gandino|IT09|Gandino|45.81|9.9|10|5541|3176330
it-goito|IT09|Goito|45.25|10.66|10|5538|3176014
it-carcare|IT08|Carcare|44.35|8.29|10|5537|3180557
it-amelia|IT18|Amelia|42.55|12.42|10|5537|3183113
pl-czaniec|PL83|Czaniec|49.85|19.25|10|5536|3101220
it-vernio|IT16|Vernio|44.05|11.15|10|5535|3164533
it-adro|IT09|Adro|45.62|9.96|10|5535|3183461
pl-smigiel|PL86|Śmigiel|52.01|16.53|10|5531|3085391
it-corsano|IT13|Corsano|39.89|18.37|10|5526|2524918
it-dairago|IT09|Dairago|45.57|8.86|10|5519|3177651
pl-dzierzgon|PL82|Dzierzgoń|53.92|19.35|10|5518|3099842
it-ascoli-satriano|IT13|Ascoli Satriano|41.2|15.57|10|5518|3182747
it-valle-aurina|IT17|Valle Aurina|47|11.98|10|5517|6534793
pl-chocznia|PL77|Chocznia|49.87|19.45|10|5510|3101691
it-montenero-di-bisaccia|IT11|Montenero di Bisaccia|41.96|14.78|10|5508|3172821
it-lipomo|IT09|Lipomo|45.79|9.12|10|5508|6535128
it-santa-caterina-villarmosa|IT15|Santa Caterina Villarmosa|37.59|14.04|10|5507|2523366
pl-miedzyzdroje|PL87|Międzyzdroje|53.93|14.45|10|5502|3091961
it-urbania|IT10|Urbania|43.67|12.52|10|5499|3165038
it-calvi-risorta|IT04|Calvi Risorta|41.22|14.13|10|5499|9036386
it-cumiana|IT12|Cumiana|44.98|7.38|10|5498|3177704
it-passirano|IT09|Passirano|45.6|10.07|10|5495|3171416
it-ospedaletto-euganeo|IT20|Ospedaletto Euganeo|45.22|11.6|10|5494|3171829
it-ceggia|IT20|Ceggia|45.69|12.64|10|5493|3179220
it-presicce|IT13|Presicce|39.9|18.26|10|5482|2523681
it-sedico|IT20|Sedico|46.11|12.09|10|5478|3166826
pl-kuznia-raciborska|PL83|Kuźnia Raciborska|50.2|18.31|10|5472|3094164
it-breganze|IT20|Breganze|45.7|11.56|10|5470|3181583
it-borgo-val-di-taro|IT05|Borgo Val di Taro|44.49|9.77|10|5466|3181746
it-carugo|IT09|Carugo|45.71|9.2|10|5466|6535116
it-aviano-castello|IT06|Aviano-Castello|46.07|12.58|10|5465|3179596
pl-radymno|PL80|Radymno|49.95|22.82|10|5464|760727
it-cavezzo|IT05|Cavezzo|44.84|11.03|10|5464|3179272
it-dronero|IT12|Dronero|44.46|7.36|10|5454|3177474
it-candiolo|IT12|Candiolo|44.96|7.6|10|5452|3180861
pl-glogow-malopolski|PL80|Głogów Małopolski|50.15|21.96|10|5451|772086
pl-choroszcz|PL81|Choroszcz|53.14|22.99|10|5449|774393
it-limena|IT20|Limena|45.47|11.85|10|5448|3174718
it-pasian-di-prato|IT06|Pasian di Prato|46.05|13.19|10|5447|3171432
it-rudiano|IT09|Rudiano|45.49|9.89|10|5445|3168816
it-orvieto|IT18|Orvieto|42.72|12.11|10|5440|3171874
it-bolgare|IT09|Bolgare|45.63|9.81|10|5440|6535162
it-casarza-ligure|IT08|Casarza Ligure|44.27|9.45|10|5439|6534382
it-chiuduno|IT09|Chiuduno|45.65|9.85|10|5434|6535164
pl-czerwonak|PL86|Czerwonak|52.46|16.98|10|5432|3100971
it-varallo|IT12|Varallo|45.81|8.26|10|5427|3164718
it-cortina-d-ampezzo|IT20|Cortina d'Ampezzo|46.54|12.14|10|5423|3177952
pl-katy-wroclawskie|PL72|Kąty Wrocławskie|51.03|16.77|10|5418|3096444
pl-siewierz|PL83|Siewierz|50.47|19.23|10|5417|3085925
it-soncino|IT09|Soncino|45.4|9.87|10|5416|3166399
it-san-giovanni-in-marignano|IT05|San Giovanni in Marignano|43.94|12.71|10|5409|3168240
it-traversetolo|IT05|Traversetolo|44.64|10.38|10|5406|3165291
it-corigliano-calabro|IT03|Corigliano Calabro|39.6|16.52|10|5402|2524929
it-alezio|IT13|Alezio|40.06|18.06|10|5397|3183295
it-bussoleno|IT12|Bussoleno|45.14|7.14|10|5396|3181358
it-vobarno|IT09|Vobarno|45.64|10.5|10|5395|3164002
it-popoli|IT01|Popoli|42.17|13.83|10|5394|3170175
it-pontenure|IT05|Pontenure|45|9.79|10|5385|3170232
it-masera-di-padova|IT20|Maserà di Padova|45.32|11.87|10|5383|3173800
it-solbiate-olona|IT09|Solbiate Olona|45.65|8.88|10|5380|3166439
it-grazzanise|IT04|Grazzanise|41.09|14.1|10|5378|3175856
it-bracigliano|IT04|Bracigliano|40.82|14.71|10|5375|3181622
pl-lesznowola|PL78|Lesznowola|52.09|20.93|10|5374|766369
it-camerano|IT10|Camerano|43.53|13.55|10|5368|3181102
it-sant-elpidio-a-mare|IT10|Sant'Elpidio a Mare|43.23|13.69|10|5365|3167333
it-grassano|IT02|Grassano|40.63|16.28|10|5363|3175880
pl-jezowe|PL80|Jeżowe|50.37|22.13|10|5358|770045
it-vipiteno|IT17|Vipiteno|46.89|11.43|10|5356|3164065
it-grottaminarda|IT04|Grottaminarda|41.07|15.06|10|5355|3175772
it-carnago|IT09|Carnago|45.72|8.83|10|5354|3180488
it-monteiasi|IT13|Monteiasi|40.5|17.38|10|5350|3172886
it-torrita-di-siena|IT16|Torrita di Siena|43.17|11.78|10|5347|3165381
it-castiglione-del-lago|IT18|Castiglione del Lago|43.12|12.04|10|5344|3179419
it-castelnuovo-del-garda|IT20|Castelnuovo del Garda|45.44|10.76|10|5341|6534221
it-arienzo|IT04|Arienzo|41.03|14.5|10|5333|3182848
it-ala|IT17|Ala|45.76|11|10|5331|3183374
it-montorio|IT20|Montorio|45.46|11.07|10|5330|3172642
it-roveredo-in-piano|IT06|Roveredo in Piano|46.01|12.62|10|5323|3168858
it-samassi|IT14|Samassi|39.48|8.91|10|5321|2523537
it-albisola-marina|IT08|Albisola Marina|44.33|8.51|10|5314|3183314
it-corigliano-d-otranto|IT13|Corigliano d'Otranto|40.16|18.26|10|5313|3178095
it-san-benedetto-po|IT09|San Benedetto Po|45.05|10.93|10|5312|3168546
it-mugnano-del-cardinale|IT04|Mugnano del Cardinale|40.94|14.64|10|5312|3172473
it-iseo|IT09|Iseo|45.66|10.05|10|5311|3175447
it-camposano|IT04|Camposano|40.95|14.53|10|5309|3180918
it-poggio-renatico|IT05|Poggio Renatico|44.77|11.49|10|5306|3170442
pl-bolkow|PL72|Bolków|50.92|16.1|10|5304|3102969
it-vanzaghello|IT09|Vanzaghello|45.58|8.78|10|5303|3164728
it-nole|IT12|Nole|45.24|7.57|10|5298|3172226
pl-bychawa|PL75|Bychawa|51.02|22.53|10|5297|774730
pl-ornontowice|PL83|Ornontowice|50.19|18.75|10|5291|3089987
it-vazzola|IT20|Vazzola|45.84|12.41|10|5283|3164665
it-cambiago|IT09|Cambiago|45.58|9.44|10|5283|3181112
it-narni|IT18|Narni|42.52|12.53|10|5279|3172377
pl-goscicino|PL82|Gościcino|54.6|18.15|10|5278|3098686
it-marmirolo|IT09|Marmirolo|45.22|10.76|10|5276|3173895
it-vado-centro|IT08|Vado Centro|44.27|8.43|10|5276|8948779
it-besnate|IT09|Besnate|45.7|8.77|10|5272|3182112
it-capranica|IT07|Capranica|42.26|12.17|10|5271|3180644
it-capiago-intimiano-olmeda|IT09|Capiago-Intimiano-Olmeda|45.77|9.13|10|5270|6535115
it-sessa-aurunca|IT04|Sessa Aurunca|41.24|13.93|10|5269|3166614
it-lavena-ponte-tresa|IT09|Lavena Ponte Tresa|45.97|8.86|10|5268|3170213
it-maiori|IT04|Maiori|40.65|14.64|10|5268|3174214
pl-stryszawa|PL77|Stryszawa|49.71|19.52|10|5266|3084460
pl-wyrzysk|PL86|Wyrzysk|53.15|17.27|10|5263|3081158
it-zelarino|IT20|Zelarino|45.52|12.21|10|5260|3163898
pl-szczebrzeszyn|PL75|Szczebrzeszyn|50.69|22.98|10|5255|757452
it-lovere|IT09|Lovere|45.81|10.07|10|5255|3174543
pl-debrzno|PL82|Debrzno|53.54|17.24|10|5251|3100489
it-albizzate|IT09|Albizzate|45.73|8.8|10|5251|3183311
it-pisogne|IT09|Pisogne|45.81|10.11|10|5248|3170627
it-siziano|IT09|Siziano|45.32|9.2|10|5244|3166479
it-montanaro|IT12|Montanaro|45.23|7.85|10|5244|3173074
pl-jaworzyna-slaska|PL72|Jaworzyna Śląska|50.91|16.43|10|5242|3097328
it-torreglia|IT20|Torreglia|45.34|11.74|10|5241|3165438
it-santorso|IT20|Santorso|45.73|11.39|10|5236|3167268
it-monteforte-d-alpone|IT20|Monteforte d'Alpone|45.42|11.28|10|5235|3172922
it-linguaglossa|IT15|Linguaglossa|37.84|15.14|10|5234|2524382
pl-szczytna|PL72|Szczytna|50.41|16.45|10|5234|3083749
it-romentino|IT12|Romentino|45.46|8.72|10|5234|3169035
it-palosco|IT09|Palosco|45.59|9.84|10|5233|3171550
it-sannazzaro-de-burgondi|IT09|Sannazzaro de' Burgondi|45.1|8.91|10|5232|3167945
it-eremo|IT09|Eremo|45.13|10.74|10|5232|8948780
it-rastignano-carteria-di-sesto|IT05|Rastignano-Carteria di Sesto|44.44|11.36|10|5231|6692061
it-gonzaga|IT09|Gonzaga|44.95|10.82|10|5230|3176002
pl-reszel|PL85|Reszel|54.05|21.15|10|5226|760488
it-busalla|IT08|Busalla|44.57|8.95|10|5216|3181383
it-san-benigno-canavese|IT12|San Benigno Canavese|45.23|7.78|10|5214|3168544
it-mattarello|IT17|Mattarello|46.01|11.13|10|5214|3173704
it-cellamare|IT13|Cellamare|41.02|16.93|10|5209|3179208
it-pontremoli|IT16|Pontremoli|44.38|9.88|10|5208|3170191
it-caluso|IT12|Caluso|45.3|7.89|10|5203|3181164
pl-malkinia-gorna|PL78|Małkinia Górna|52.69|22.03|10|5199|765328
it-calcinelli|IT10|Calcinelli|43.75|12.92|10|5198|3181222
it-rossano|IT03|Rossano|39.58|16.63|10|5194|2523578
pl-jordanow|PL77|Jordanów|49.65|19.83|10|5194|3097107
pl-oleszyce|PL80|Oleszyce|50.17|23.03|10|5193|763260
it-trenzano|IT09|Trenzano|45.48|10.01|10|5189|6535205
it-rosolina|IT20|Rosolina|45.08|12.23|9|5185|3168927
it-tavazzano|IT09|Tavazzano|45.33|9.4|9|5183|3165892
it-polla|IT04|Polla|40.51|15.5|9|5182|3170376
it-neviano|IT13|Neviano|40.11|18.12|9|5182|3172283
it-brusaporto|IT09|Brusaporto|45.67|9.76|9|5182|6301942
pl-otmuchow|PL79|Otmuchów|50.47|17.17|9|5181|3089642
it-decima|IT05|Decima|44.71|11.23|9|5181|3177640
it-lamporecchio|IT16|Lamporecchio|43.81|10.88|9|5179|3175182
it-casorezzo|IT09|Casorezzo|45.52|8.9|9|5179|3179807
pl-marklowice|PL83|Markłowice|50.02|18.52|9|5173|3092276
it-manzano|IT06|Manzano|45.99|13.38|9|5168|3174045
it-rio-saliceto|IT05|Rio Saliceto|44.81|10.8|9|5167|3169324
it-larino|IT11|Larino|41.8|14.92|9|5164|3175105
it-scarperia|IT16|Scarperia|43.99|11.35|9|5163|3166955
it-rosate|IT09|Rosate|45.35|9.02|9|5158|3168954
it-teano|IT04|Teano|41.25|14.07|9|5154|3165856
it-noventa-di-piave|IT20|Noventa di Piave|45.66|12.53|9|5154|3172175
it-ceriale|IT08|Ceriale|44.09|8.23|9|5152|3179079
it-calcinate|IT09|Calcinate|45.62|9.8|9|5152|3181224
it-altavilla-milicia|IT15|Altavilla Milicia|38.04|13.55|9|5151|2525734
it-ceriano-laghetto|IT09|Ceriano Laghetto|45.63|9.08|9|5149|3179076
it-arbizzano-santa-maria|IT20|Arbizzano-Santa Maria|45.49|10.94|9|5148|8129098
pl-zolynia|PL80|Żołynia|50.16|22.31|9|5145|753130
pl-komorniki|PL86|Komorniki|52.34|16.81|9|5144|3095396
it-stornara|IT13|Stornara|41.29|15.77|9|5144|3166125
it-formello|IT07|Formello|42.06|12.39|9|5143|3176739
pl-strzalkowo|PL86|Strzałkowo|52.31|17.82|9|5140|3084449
pl-komorow|PL78|Komorów|52.15|20.82|9|5136|768315
it-san-cipirello|IT15|San Cipirello|37.96|13.18|9|5136|2523511
it-torchiarolo|IT13|Torchiarolo|40.48|18.05|9|5136|3165535
it-cosio-valtellino|IT09|Cosio Valtellino|46.14|9.55|9|5135|6534726
it-castiglione-torinese|IT12|Castiglione Torinese|45.12|7.81|9|5131|6535390
it-diano-marina|IT08|Diano Marina|43.91|8.08|9|5130|3177595
pl-zagorz|PL80|Zagórz|49.51|22.27|9|5129|754195
it-cerda|IT15|Cerda|37.91|13.81|9|5129|2525026
pl-ilza|PL78|Iłża|51.16|21.24|9|5121|770792
it-cotronei|IT03|Cotronei|39.16|16.78|9|5121|2524901
it-bottanuco|IT09|Bottanuco|45.64|9.51|9|5121|3181668
it-bientina|IT16|Bientina|43.71|10.62|9|5121|3182040
it-bagno-a-ripoli|IT16|Bagno a Ripoli|43.75|11.32|9|5121|3182522
it-telese|IT04|Telese|41.22|14.53|9|5120|3165842
it-barzano|IT09|Barzanò|45.73|9.31|9|5120|3182325
pl-nowogrod-bobrzanski|PL76|Nowogród Bobrzański|51.8|15.24|9|5114|3090553
it-bregnano|IT09|Bregnano|45.7|9.06|9|5113|6534464
pl-janowiec-wielkopolski|PL73|Janowiec Wielkopolski|52.76|17.49|9|5110|3097594
it-canzo|IT09|Canzo|45.85|9.27|9|5109|3180754
it-fabrica-di-roma|IT07|Fabrica di Roma|42.33|12.3|9|5108|3177314
it-montorio-al-vomano|IT01|Montorio al Vomano|42.58|13.64|9|5107|3172646
it-boretto|IT05|Boretto|44.9|10.55|9|5106|3181854
it-san-gregorio-di-catania|IT15|San Gregorio di Catania|37.57|15.11|9|5100|2523448
pl-myslakowice|PL72|Mysłakowice|50.84|15.78|9|5100|3091263
it-tuglie|IT13|Tuglie|40.07|18.1|9|5100|3165116
it-soleto|IT13|Soleto|40.19|18.21|9|5098|3166428
it-fragagnano|IT13|Fragagnano|40.43|17.48|9|5098|3176616
it-montebello-vicentino|IT20|Montebello Vicentino|45.46|11.38|9|5097|3173030
it-pineto|IT01|Pineto|42.61|14.07|9|5096|3170692
it-cagli|IT10|Cagli|43.55|12.65|9|5094|3181277
pl-czempin|PL86|Czempiń|52.14|16.76|9|5093|3101053
it-san-nicolo-a-tordino|IT01|San Nicolò a Tordino|42.7|13.8|9|5092|8948781
it-ponte-nelle-alpi-polpet|IT20|Ponte nelle Alpi-Polpet|46.19|12.28|9|5089|3170367
it-villadose|IT20|Villadose|45.07|11.9|9|5086|3164254
it-mirabella-imbaccari|IT15|Mirabella Imbaccari|37.33|14.45|9|5085|2524135
it-alessano|IT13|Alessano|39.89|18.33|9|5078|2525748
it-villa-pigna|IT10|Villa Pigna|42.83|13.63|9|5077|8449950
pl-zbaszynek|PL76|Zbąszynek|52.24|15.82|9|5073|3080494
it-villanuova-sul-clisi|IT09|Villanuova sul Clisi|45.6|10.45|9|5067|3164172
pl-bierutow|PL72|Bierutów|51.12|17.55|9|5065|3103364
pl-jedlina-zdroj|PL72|Jedlina-Zdrój|50.72|16.35|9|5062|3097301
it-villa-raspa|IT01|Villa Raspa|42.46|14.18|9|5059|8948782
it-lagonegro|IT02|Lagonegro|40.13|15.76|9|5056|3175253
it-bisignano|IT03|Bisignano|39.51|16.28|9|5055|2525550
it-martignacco|IT06|Martignacco|46.09|13.14|9|5050|3173845
it-pozzuolo-martesana|IT09|Pozzuolo Martesana|45.51|9.46|9|5050|6534488
pl-zebrzydowice|PL83|Zebrzydowice|49.88|18.61|9|5046|3080369
it-donoratico|IT16|Donoratico|43.17|10.57|9|5046|6698405
it-tecchiena|IT07|Tecchiena|41.69|13.35|9|5044|3165685
it-gorla-maggiore|IT09|Gorla Maggiore|45.66|8.9|9|5043|3175984
it-gagliano-del-capo|IT13|Gagliano del Capo|39.84|18.37|9|5042|2524685
pl-ludwin|PL75|Ludwin|51.35|22.91|9|5041|765804
it-soave|IT20|Soave|45.42|11.25|9|5035|3166468
pl-piotrkow-kujawski|PL73|Piotrków Kujawski|52.55|18.5|9|5030|3088977
it-casalbordino-miracoli|IT01|Casalbordino-Miracoli|42.15|14.6|9|5028|3180247
it-caponago|IT09|Caponago|45.57|9.38|9|5027|6535768
it-fosso|IT20|Fossò|45.39|12.05|9|5021|3218993
pl-muszyna|PL77|Muszyna|49.36|20.9|9|5018|764241
it-narni-scalo|IT18|Narni Scalo|42.54|12.52|9|5010|3172376
it-almese-rivera|IT12|Almese-Rivera|45.12|7.4|9|5009|3183257
it-marina-di-andora|IT08|Marina di Andora|43.95|8.15|9|5008|3173937
pl-wieprz|PL77|Wieprz|49.89|19.36|9|5002|3082192
it-terme|IT15|Terme|38.14|15.16|9|5002|6534814
it-santa-venerina|IT15|Santa Venerina|37.69|15.14|9|5000|2523280
pl-krzemieniewo|PL86|Krzemieniewo|51.86|16.83|9|5000|3094525
it-aci-trezza|IT15|Aci Trezza|37.56|15.16|9|5000|6559422
it-acitrezza|IT15|Acitrezza|37.56|15.16|9|5000|6950976
it-ponte-felcino|IT18|Ponte Felcino|43.13|12.45|9|5000|8394121
it-landriano|IT09|Landriano|45.31|9.26|9|4998|3175168
it-torrebelvicino|IT20|Torrebelvicino|45.72|11.32|9|4993|3165473
it-stornarella|IT13|Stornarella|41.26|15.73|9|4992|3166124
it-arquata-scrivia|IT12|Arquata Scrivia|44.69|8.89|9|4992|3182803
it-marina-di-ginosa|IT13|Marina di Ginosa|40.43|16.88|9|4989|3176096
it-moie|IT10|Moie|43.5|13.13|9|4985|3173308
it-cividate-al-piano|IT09|Cividate al Piano|45.55|9.83|9|4985|3178603
it-castelnuovo-di-garfagnana|IT16|Castelnuovo di Garfagnana|44.11|10.41|9|4983|3179523
pl-karpacz|PL72|Karpacz|50.78|15.76|9|4979|3096576
it-mistretta|IT15|Mistretta|37.93|14.36|9|4976|2524122
it-marina-di-montemarciano|IT10|Marina di Montemarciano|43.65|13.34|9|4976|3173930
pl-jadowniki|PL77|Jadowniki|49.96|20.64|9|4975|770661
it-mezzocorona|IT17|Mezzocorona|46.21|11.12|9|4975|3173485
it-cordignano|IT20|Cordignano|45.95|12.42|9|4974|3178110
pl-nowe-skalmierzyce|PL86|Nowe Skalmierzyce|51.71|17.99|9|4961|3090597
pl-odolanow|PL86|Odolanów|51.57|17.67|9|4960|3090315
it-arosio|IT09|Arosio|45.72|9.21|9|4960|3182811
it-brolo|IT15|Brolo|38.16|14.83|9|4949|2525499
pl-ciechanowiec|PL81|Ciechanowiec|52.68|22.5|9|4946|774207
it-casaleone|IT20|Casaleone|45.17|11.19|9|4943|3180205
it-fagagna|IT06|Fagagna|46.11|13.09|9|4942|3177292
it-verzuolo|IT12|Verzuolo|44.59|7.48|9|4940|3164499
it-lanusei|IT14|Lanusei|39.88|9.54|9|4935|2524454
it-camogli|IT08|Camogli|44.35|9.15|9|4934|3181071
it-amalfi|IT04|Amalfi|40.63|14.6|9|4933|3183130
it-aidone|IT15|Aidone|37.41|14.45|9|4929|2525761
it-osio-sopra|IT09|Osio Sopra|45.63|9.58|9|4927|6535779
it-san-tammaro|IT04|San Tammaro|41.08|14.23|9|4925|3167510
it-presezzo|IT09|Presezzo|45.69|9.57|9|4918|6534973
it-pezze-di-greco|IT13|Pezze di Greco|40.81|17.41|9|4917|3171065
it-palazzo-san-gervasio|IT02|Palazzo San Gervasio|40.93|15.98|9|4917|3171619
it-canova-san-zeno|IT09|Canova-San Zeno|45.72|9.4|9|4915|8948783
it-otranto|IT13|Otranto|40.15|18.49|9|4914|3171785
it-valverde|IT15|Valverde|37.58|15.12|9|4913|6535328
it-centuripe|IT15|Centuripe|37.62|14.74|9|4910|2525032
it-jerago-con-orago|IT09|Jerago Con Orago|45.7|8.8|9|4910|6534922
it-trevi|IT18|Trevi|42.88|12.75|9|4906|3165209
it-borghetto-santo-spirito|IT08|Borghetto Santo Spirito|44.11|8.24|9|4904|3181832
it-minerbio|IT05|Minerbio|44.62|11.47|9|4903|3173407
pl-gorowo-ilaweckie|PL85|Górowo Iławeckie|54.29|20.49|9|4900|771779
pl-pcim|PL77|Pcim|49.75|19.97|9|4900|3089310
it-lanzo-torinese|IT12|Lanzo Torinese|45.28|7.48|9|4900|3175150
it-gorlago|IT09|Gorlago|45.67|9.82|9|4898|6534970
it-montirone|IT09|Montirone|45.45|10.23|9|4896|6535198
pl-istebna|PL83|Istebna|49.56|18.91|9|4895|3097865
it-sannicola|IT13|Sannicola|40.09|18.07|9|4895|3167938
it-basiliano|IT06|Basiliano|46.01|13.07|9|4894|3182308
pl-laskarzew|PL78|Łaskarzew|51.79|21.59|9|4893|766757
it-lurago-d-erba|IT09|Lurago d'Erba|45.75|9.22|9|4892|3174439
it-canino|IT07|Canino|42.47|11.75|9|4891|3180838
it-san-pietro-di-feletto|IT20|San Pietro di Feletto|45.91|12.25|9|4890|3167830
pl-duszniki-zdroj|PL72|Duszniki-Zdrój|50.4|16.39|9|4888|3099992
it-irsina|IT02|Irsina|40.75|16.24|9|4888|3175466
it-terranova-da-sibari|IT03|Terranova da Sibari|39.66|16.34|9|4887|2522956
it-leporano-marina|IT13|Leporano Marina|40.38|17.31|9|4887|9036387
it-tortora-marina|IT03|Tortora Marina|39.92|15.77|9|4884|9036388
it-pula|IT14|Pula|39.01|9|9|4883|2523675
it-muro-leccese|IT13|Muro Leccese|40.1|18.34|9|4883|3172437
it-monteroni-d-arbia|IT16|Monteroni d'Arbia|43.23|11.42|9|4881|3172775
it-guagnano|IT13|Guagnano|40.4|17.95|9|4881|3175735
it-piombino-dese|IT20|Piombino Dese|45.61|11.99|9|4879|3170670
it-mapello|IT09|Mapello|45.71|9.55|9|4878|3174038
it-bardolino|IT20|Bardolino|45.54|10.73|9|4873|3182364
it-caronno-varesino|IT09|Caronno Varesino|45.74|8.83|9|4873|6534913
pl-jasienica|PL83|Jasienica|49.81|18.92|9|4872|3097472
it-san-giustino|IT18|San Giustino|43.55|12.18|9|4862|3168207
it-nova-siri-scalo|IT02|Nova Siri Scalo|40.13|16.64|9|4862|6951083
it-santa-margherita|IT09|Santa Margherita|45.63|9.23|9|4862|8948784
pl-budzyn|PL86|Budzyń|52.89|16.99|9|4861|3102162
it-santa-ninfa|IT15|Santa Ninfa|37.77|12.88|9|4856|2523304
it-laureana-di-borrello|IT03|Laureana di Borrello|38.49|16.08|9|4852|2524430
it-setteville|IT07|Setteville|41.94|12.65|9|4851|8948785
it-ponte-buggianese|IT16|Ponte Buggianese|43.85|10.75|9|4850|3170295
it-medolla|IT05|Medolla|44.85|11.07|9|4850|3173656
it-lioni|IT04|Lioni|40.88|15.18|9|4847|3174697
it-pagliare|IT10|Pagliare|42.87|13.77|9|4847|8948786
it-botricello|IT03|Botricello|38.93|16.86|9|4846|2525517
it-guglionesi|IT11|Guglionesi|41.92|14.92|9|4844|3175680
it-sovere|IT09|Sovere|45.81|10.03|9|4838|3166321
it-selci-lama|IT18|Selci-Lama|43.52|12.21|9|4837|3175224
pl-sulkowice-77|PL77|Sułkowice|49.82|19.36|9|4835|3084195
it-rometta-marea|IT15|Rometta Marea|38.23|15.41|9|4835|8948787
it-piazzola|IT04|Piazzola|40.87|14.5|9|4834|8948788
it-concordia-sulla-secchia|IT05|Concordia sulla Secchia|44.91|10.99|9|4832|3178202
it-nicotera|IT03|Nicotera|38.55|15.94|9|4831|2524008
it-serrenti|IT14|Serrenti|39.49|8.98|9|4819|2523142
it-acquarica-del-capo|IT13|Acquarica del Capo|39.91|18.25|9|4813|2525778
it-montelepre|IT15|Montelepre|38.09|13.18|9|4811|2524070
it-rufina|IT16|Rufina|43.82|11.49|9|4809|3168813
it-cologna-veneta|IT20|Cologna Veneta|45.31|11.38|9|4807|3178288
it-fontane-zurane-gresine|IT09|Fontane-Zurane-Gresine|45.63|10.05|9|4806|3175842
it-cisano-bergamasco|IT09|Cisano Bergamasco|45.74|9.47|9|4803|3178644
it-carpaneto-piacentino|IT05|Carpaneto Piacentino|44.91|9.79|9|4802|3180457
it-peseggia-gardigiano|IT20|Peseggia-Gardigiano|45.56|12.18|9|4798|3219037
it-capistrello|IT01|Capistrello|41.97|13.4|9|4795|3180712
it-caselle-20|IT20|Caselle|45.41|10.9|9|4791|6951015
it-guardiagrele|IT01|Guardiagrele|42.19|14.22|9|4789|3175709
it-merine|IT13|Merine|40.33|18.22|9|4785|3173547
it-grezzana|IT20|Grezzana|45.52|11.02|9|4784|3175830
it-guidizzolo|IT09|Guidizzolo|45.32|10.58|9|4782|3175679
it-roveleto|IT05|Roveleto|44.96|9.85|9|4782|8948789
pl-zator|PL77|Zator|50|19.44|9|4779|3080590
it-colle-verde|IT07|Colle Verde|41.98|12.62|9|4777|8948790
it-poncarale|IT09|Poncarale|45.46|10.18|9|4774|3170328
it-calcio|IT09|Calcio|45.51|9.85|9|4772|3181220
it-tricarico|IT02|Tricarico|40.61|16.14|9|4771|3165191
pl-czarny-bor|PL72|Czarny Bór|50.77|16.13|9|4769|3101117
it-castelnuovo-scrivia|IT12|Castelnuovo Scrivia|44.98|8.88|9|4768|3179513
pl-jablonka|PL77|Jabłonka|49.48|19.69|9|4767|3097823
it-pavona|IT07|Pavona|41.73|12.62|9|4766|3171361
it-talamona|IT09|Talamona|46.14|9.61|9|4766|6535138
it-pinarella|IT05|Pinarella|44.24|12.37|9|4762|3170698
it-san-paolo-d-argon|IT09|San Paolo d'Argon|45.69|9.8|9|4757|6534511
it-maruggio|IT13|Maruggio|40.32|17.57|9|4756|3173830
pl-redziny|PL83|Rędziny|50.86|19.22|9|4753|3087256
it-piano|IT04|Piano|40.82|14.76|9|4745|3170957
pl-olszyna|PL72|Olszyna|51.07|15.37|9|4739|3090099
it-vidigulfo|IT09|Vidigulfo|45.29|9.23|9|4735|3164391
it-porto-garibaldi|IT05|Porto Garibaldi|44.68|12.24|9|4732|3170087
pl-brusy|PL82|Brusy|53.88|17.72|9|4728|3102488
it-bellona|IT04|Bellona|41.16|14.23|9|4727|3182213
it-poviglio|IT05|Poviglio|44.84|10.54|9|4726|3170017
it-baiano|IT04|Baiano|40.95|14.62|9|4726|3182484
it-reana-del-rojale|IT06|Reana del Rojale|46.14|13.25|9|4726|6534641
it-angera|IT09|Angera|45.78|8.58|9|4724|3183067
pl-ruciane-nida|PL85|Ruciane-Nida|53.64|21.54|9|4722|760166
it-telgate|IT09|Telgate|45.63|9.85|9|4720|3165840
pl-kcynia|PL73|Kcynia|52.99|17.49|9|4716|3096385
it-vertova|IT09|Vertova|45.81|9.85|9|4714|3164504
it-busseto|IT05|Busseto|44.98|10.04|9|4711|3181364
it-portella-di-mare|IT15|Portella di Mare|38.07|13.46|9|4707|2523715
pl-zurawica|PL80|Żurawica|49.82|22.79|9|4702|753056
pl-kobior|PL83|Kobiór|50.06|18.93|9|4702|3095958
pl-bulowice|PL77|Bulowice|49.88|19.29|9|4700|3102058
it-vergato|IT05|Vergato|44.28|11.11|9|4697|3164552
it-sona|IT20|Sona|45.43|10.84|9|4697|3166400
pl-ozarow|PL84|Ożarów|50.89|21.67|9|4689|762774
pl-zabierzow|PL77|Zabierzów|50.11|19.8|9|4689|3081060
it-sant-ambrogio-di-torino|IT12|Sant'Ambrogio di Torino|45.1|7.37|9|4688|3167514
it-butera|IT15|Butera|37.19|14.18|9|4683|2525480
it-santa-croce-di-magliano|IT11|Santa Croce di Magliano|41.71|14.99|9|4683|3167660
pl-raciaz|PL78|Raciąż|52.78|20.12|9|4676|760844
it-chiaramonte-gulfi|IT15|Chiaramonte Gulfi|37.03|14.7|9|4676|2525010
it-pegognaga|IT09|Pegognaga|44.99|10.86|9|4676|3171305
pl-pisarzowice|PL83|Pisarzowice|49.88|19.15|9|4673|3088931
it-strambino|IT12|Strambino|45.38|7.89|9|4673|3166110
it-rivanazzano|IT09|Rivanazzano|44.93|9.01|9|4671|3169258
it-guardia-sanframondi|IT04|Guardia Sanframondi|41.26|14.6|9|4671|3175703
it-piamborno|IT09|Piamborno|45.92|10.23|9|4670|3171012
it-campomorone|IT08|Campomorone|44.51|8.89|9|4669|3180940
it-santo-stefano-ticino|IT09|Santo Stefano Ticino|45.49|8.92|9|4667|3167240
it-arsago-seprio|IT09|Arsago Seprio|45.69|8.74|9|4667|3182793
it-acquedolci|IT15|Acquedolci|38.06|14.59|9|4664|2525773
it-casale-di-scodosia|IT20|Casale di Scodosia|45.19|11.47|9|4661|3180215
it-lauria|IT02|Lauria|40.05|15.84|9|4660|3175034
it-serravalle-sesia|IT12|Serravalle Sesia|45.68|8.31|9|4656|3166636
it-buscate|IT09|Buscate|45.54|8.81|9|4656|3181379
it-marcallo|IT09|Marcallo|45.48|8.87|9|4654|3174009
it-rogliano|IT03|Rogliano|39.18|16.32|9|4648|2523589
pl-lesna|PL72|Leśna|51.02|15.26|9|4648|3093589
it-tagliacozzo|IT01|Tagliacozzo|42.07|13.25|9|4637|3165991
it-robecchetto-con-induno|IT09|Robecchetto Con Induno|45.53|8.77|9|4634|3169211
it-trezzano-rosa|IT09|Trezzano Rosa|45.58|9.49|9|4632|3165199
it-brivio|IT09|Brivio|45.74|9.44|9|4631|3181516
it-favria|IT12|Favria|45.33|7.69|9|4630|3177140
it-villastellone|IT12|Villastellone|44.92|7.74|9|4629|3164128
it-rocca-di-neto|IT03|Rocca di Neto|39.18|17.01|9|4623|2523603
it-montalto-di-castro|IT07|Montalto di Castro|42.35|11.61|9|4623|3173082
it-regoledo|IT09|Regoledo|46.13|9.55|9|4621|8948792
it-porotto-cassama|IT05|Porotto-Cassama|44.85|11.55|9|4618|3170137
it-carvico|IT09|Carvico|45.7|9.49|9|4618|3180381
pl-krosniewice|PL74|Krośniewice|52.26|19.17|9|4610|3094638
it-figino-serenza|IT09|Figino Serenza|45.71|9.13|9|4610|6535124
it-prata-di-pordenone|IT06|Prata di Pordenone|45.89|12.59|9|4608|3169935
pl-slopnice|PL77|Słopnice|49.68|20.34|9|4601|758887
pl-sliwice|PL73|Śliwice|53.71|18.17|9|4600|3085565
it-melicucco|IT03|Melicucco|38.43|16.06|9|4599|2524188
it-nove|IT20|Nove|45.72|11.68|9|4599|3172183
it-genazzano|IT07|Genazzano|41.83|12.97|9|4599|3176230
it-castiglione-d-adda|IT09|Castiglione d'Adda|45.22|9.69|9|4598|3179423
it-gozzano|IT12|Gozzano|45.74|8.44|9|4596|3175968
it-bagnolo-cremasco|IT09|Bagnolo Cremasco|45.36|9.61|9|4592|3182503
it-montignano-marzocca|IT10|Montignano-Marzocca|43.67|13.29|9|4590|8687794
it-santa-giustina|IT20|Santa Giustina|46.08|12.04|9|4587|3167634
it-casnate-con-bernate|IT09|Casnate Con Bernate|45.76|9.07|9|4584|6534417
it-impruneta|IT16|Impruneta|43.68|11.25|9|4576|3175528
it-cassibile|IT15|Cassibile|36.98|15.2|9|4573|2525108
it-calatafimi|IT15|Calatafimi|37.91|12.86|9|4572|2525458
it-mineo|IT15|Mineo|37.26|14.69|9|4567|2524142
it-incisa-in-val-d-arno|IT16|Incisa in Val d'Arno|43.65|11.45|9|4566|3175525
pl-biecz|PL77|Biecz|49.74|21.26|9|4564|776053
it-bisacquino|IT15|Bisacquino|37.7|13.26|9|4557|2525552
it-arcene|IT09|Arcene|45.58|9.61|9|4556|3182919
it-visciano|IT04|Visciano|40.92|14.58|9|4550|3164057
it-binago|IT09|Binago|45.78|8.92|9|4550|6535747
it-altedo|IT05|Altedo|44.67|11.49|9|4549|3183168
it-pradalunga|IT09|Pradalunga|45.75|9.78|9|4548|6535784
it-spadafora|IT15|Spadafora|38.22|15.38|9|4547|2523041
it-alliste|IT13|Alliste|39.95|18.09|9|4543|2525736
pl-radziechowy|PL83|Radziechowy|49.65|19.13|9|4541|3087431
it-albinea|IT05|Albinea|44.63|10.61|9|4540|3183318
it-ciconia|IT18|Ciconia|42.73|12.13|9|4540|8948793
it-campomarino|IT11|Campomarino|41.96|15.04|9|4538|3180945
it-pagnacco|IT06|Pagnacco|46.11|13.18|9|4537|3220022
pl-pilzno|PL80|Pilzno|49.98|21.29|9|4535|762203
it-varallo-pombia|IT12|Varallo Pombia|45.67|8.63|9|4531|3164717
it-limite|IT16|Limite|43.74|10.98|9|4530|3174714
it-villa-d-adda|IT09|Villa d'Adda|45.71|9.46|9|4530|6535185
it-calci|IT16|Calci|43.73|10.52|9|4529|3181229
pl-suprasl|PL81|Supraśl|53.21|23.34|9|4526|757758
pl-brzesc-kujawski|PL73|Brześć Kujawski|52.61|18.9|9|4522|3102447
pl-korsze|PL85|Korsze|54.17|21.14|9|4521|768116
it-stigliano|IT02|Stigliano|40.4|16.23|9|4520|3166141
it-silandro|IT17|Silandro|46.63|10.77|9|4517|3166537
it-sala-baganza|IT05|Sala Baganza|44.72|10.23|9|4517|3168703
it-ploaghe|IT14|Ploaghe|40.67|8.75|9|4516|3170554
it-prizzi|IT15|Prizzi|37.72|13.43|9|4514|2523678
it-stra-montanara-pieve|IT20|Strà-Montanara-Pieve|45.42|11.16|9|4514|8948794
it-galbiate|IT09|Galbiate|45.82|9.38|9|4513|3176405
it-celle-ligure|IT08|Celle Ligure|44.35|8.55|9|4510|3179204
it-murano|IT20|Murano|45.46|12.36|9|4506|3172456
it-siculiana|IT15|Siculiana|37.34|13.42|9|4504|2523116
pl-gdow|PL77|Gdów|49.91|20.2|9|4500|772270
pl-kobylnica|PL82|Kobylnica|54.44|17|9|4500|3095926
pl-dobrzen-wielki|PL79|Dobrzeń Wielki|50.77|17.85|9|4500|3100283
it-ispra|IT09|Ispra|45.81|8.61|9|4499|3175406
pl-zduny|PL86|Zduny|51.65|17.38|9|4498|3080411
it-lomagna|IT09|Lomagna|45.67|9.38|9|4497|3174623
pl-swieradow-zdroj|PL72|Świeradów-Zdrój|50.91|15.34|9|4492|3084055
it-volta-mantovana|IT09|Volta Mantovana|45.32|10.66|9|4491|3163965
it-san-zeno-naviglio|IT09|San Zeno Naviglio|45.49|10.22|9|4490|6535204
pl-wozniki|PL83|Wożniki|50.59|19.06|9|4488|3081403
it-conselice|IT05|Conselice|44.51|11.83|9|4486|3178181
pl-jozefoslaw|PL78|Józefosław|52.1|21.05|9|4484|770008
it-osnago|IT09|Osnago|45.68|9.39|9|4483|3171844
it-carpineto-romano|IT07|Carpineto Romano|41.6|13.08|9|4483|3180431
it-campagnola-emilia|IT05|Campagnola Emilia|44.84|10.77|9|4483|3181056
it-supino|IT07|Supino|41.62|13.23|9|4482|3166023
pl-mieroszow|PL72|Mieroszów|50.67|16.19|9|4480|3091901
pl-krzepice|PL83|Krzepice|50.97|18.73|9|4479|3094513
it-dorno|IT09|Dorno|45.15|8.95|9|4479|3177508
it-calvisano|IT09|Calvisano|45.35|10.34|9|4477|3181142
pl-rejowiec-fabryczny|PL75|Rejowiec Fabryczny|51.11|23.25|9|4474|760516
it-mozzanica|IT09|Mozzanica|45.48|9.69|9|4474|3172496
it-leffe|IT09|Leffe|45.8|9.88|9|4474|3174928
pl-koszecin|PL83|Koszęcin|50.63|18.84|9|4471|3095110
pl-ogrodzieniec|PL83|Ogrodzieniec|50.45|19.52|9|4467|3090285
it-ghilarza|IT14|Ghilarza|40.12|8.84|9|4467|3176167
it-villanova-20|IT20|Villanova|45.49|11.97|9|4467|6534625
it-santa-maria-la-stella|IT15|Santa Maria la Stella|37.62|15.12|9|4467|9036389
it-ornago|IT09|Ornago|45.6|9.42|9|4466|3171939
it-san-bartolomeo-in-galdo|IT04|San Bartolomeo in Galdo|41.42|15.02|9|4465|3168560
it-passignano-sul-trasimeno|IT18|Passignano sul Trasimeno|43.19|12.14|9|4464|3171418
it-san-donato-di-lecce|IT13|San Donato di Lecce|40.27|18.18|9|4458|3168418
it-gottolengo|IT09|Gottolengo|45.29|10.27|9|4456|3175971
it-santa-giusta|IT14|Santa Giusta|39.88|8.61|9|4455|2523344
pl-ligota|PL83|Ligota|49.9|18.95|9|4454|3093433
pl-labiszyn|PL73|Łabiszyn|52.95|17.92|9|4454|3094052
pl-milowka|PL83|Milówka|49.56|19.09|9|4448|3091743
it-catenanuova|IT15|Catenanuova|37.57|14.69|9|4447|2525057
it-camerino|IT10|Camerino|43.14|13.07|9|4444|3181094
it-azzate|IT09|Azzate|45.78|8.79|9|4443|3182607
it-portoscuso|IT14|Portoscuso|39.21|8.38|9|4440|2523699
it-crespellano|IT05|Crespellano|44.51|11.13|9|4438|3177827
it-livigno|IT09|Livigno|46.54|10.13|9|4437|3174664
it-gazzada-schianno|IT09|Gazzada Schianno|45.78|8.83|9|4431|3166937
it-cannobio|IT12|Cannobio|46.06|8.7|9|4430|3180802
pl-kalwaria-zebrzydowska|PL77|Kalwaria Zebrzydowska|49.87|19.68|9|4429|3096852
it-pontirolo-nuovo|IT09|Pontirolo Nuovo|45.57|9.57|9|4428|6535783
it-canale|IT12|Canale|44.8|7.99|9|4426|3180898
it-muravera|IT14|Muravera|39.42|9.57|9|4424|2524033
it-sersale|IT03|Sersale|39.01|16.73|9|4421|2523137
it-tolfa|IT07|Tolfa|42.15|11.93|9|4421|3165593
pl-poraj|PL83|Poraj|50.68|19.22|9|4418|3088281
it-almenno-san-bartolomeo|IT09|Almenno San Bartolomeo|45.74|9.58|9|4418|3183259
it-colombaro-timoline|IT09|Colombaro-Timoline|45.64|9.99|9|4416|3178276
it-gabicce-mare|IT10|Gabicce Mare|43.96|12.76|9|4413|3176444
it-spello|IT18|Spello|42.99|12.67|9|4410|3166287
it-borso-del-grappa|IT20|Borso del Grappa|45.81|11.77|9|4410|3181715
it-atessa|IT01|Atessa|42.07|14.45|9|4410|3182700
it-valle-martella|IT07|Valle Martella|41.88|12.75|9|4410|8948795
pl-bestwina|PL83|Bestwina|49.9|19.06|9|4409|3103656
pl-bytom-odrzanski|PL76|Bytom Odrzański|51.73|15.82|9|4408|3101947
it-labico|IT07|Labico|41.79|12.87|9|4408|3175367
it-lonate-ceppino|IT09|Lonate Ceppino|45.71|8.88|9|4406|3174609
pl-nowy-staw|PL82|Nowy Staw|54.14|19.01|9|4403|3090470
pl-jasien|PL76|Jasień|51.75|15.01|9|4398|3097480
it-sant-antonio-04|IT04|Sant'Antonio|40.64|14.9|9|4398|8948796
it-trodica|IT10|Trodica|43.27|13.59|9|4397|7535964
it-mozzecane|IT20|Mozzecane|45.31|10.82|9|4394|3172494
it-santo-stefano-di-camastra|IT15|Santo Stefano di Camastra|38.01|14.35|9|4392|2523250
it-villaverla|IT20|Villaverla|45.65|11.49|9|4391|3164116
it-rosta|IT12|Rosta|45.07|7.47|9|4391|6535420
it-cazzago-san-martino-calino|IT09|Cazzago San Martino-Calino|45.58|10.02|9|4390|3179249
pl-golina|PL86|Golina|52.24|18.09|9|4387|3098949
it-luzzara|IT05|Luzzara|44.96|10.69|9|4383|3174416
it-torretta-scalzapecora|IT04|Torretta-Scalzapecora|40.91|14.13|9|4383|8948797
it-tivolille-pasquali-merenzata|IT03|Tivolille Pasquali-Merenzata|39.28|16.21|9|4381|8948798
it-ceva|IT12|Ceva|44.39|8.03|9|4378|3178930
it-piazza-tralia-pendolo|IT04|Piazza-Tralia-Pendolo|40.67|14.5|9|4378|8948800
it-tursi|IT02|Tursi|40.25|16.47|9|4377|3165084
pl-ciecina|PL83|Cięcina|49.6|19.14|9|4373|3101415
it-piazzola-sul-brenta|IT20|Piazzola sul Brenta|45.54|11.78|9|4369|3170886
pl-suchy-las|PL86|Suchy Las|52.47|16.88|9|4367|3084258
pl-bobolice|PL87|Bobolice|53.96|16.59|9|4365|3103179
it-paratico|IT09|Paratico|45.66|9.96|9|4365|3171471
it-gropello-cairoli|IT09|Gropello Cairoli|45.18|8.99|9|4365|3175798
pl-zawidow|PL83|Zawidów|51.03|15.06|9|4364|3080533
pl-zarki|PL83|Żarki|50.63|19.36|9|4363|3080674
it-san-francesco-al-campo|IT12|San Francesco al Campo|45.23|7.65|9|4363|3168362
pl-lipowa|PL83|Lipowa|49.68|19.09|8|4357|3093263
it-vailate|IT09|Vailate|45.46|9.6|8|4357|3164970
pl-resko|PL87|Resko|53.77|15.41|8|4354|3087195
it-san-giorgio-piacentino|IT05|San Giorgio Piacentino|44.95|9.74|8|4353|3168289
it-san-rocco|IT16|San Rocco|43.82|10.86|8|4353|8948801
pl-borne-sulinowo|PL87|Borne Sulinowo|53.58|16.53|8|4349|3084213
it-san-damiano-d-asti|IT12|San Damiano d'Asti|44.83|8.06|8|4349|3168440
it-nervesa-della-battaglia|IT20|Nervesa della Battaglia|45.81|12.2|8|4349|3172301
it-villa-rosa|IT01|Villa Rosa|42.85|13.92|8|4349|8948802
it-specchia|IT13|Specchia|39.94|18.3|8|4348|2523030
it-calitri|IT04|Calitri|40.93|15.4|8|4348|3181187
pl-mrocza|PL73|Mrocza|53.24|17.6|8|4347|3091351
it-monticelli-terme|IT05|Monticelli Terme|44.73|10.39|8|4345|6639617
it-orgosolo|IT14|Orgosolo|40.21|9.35|8|4342|3171962
pl-slomniki|PL77|Słomniki|50.24|20.08|8|4340|758905
it-isola-vicentina|IT20|Isola Vicentina|45.63|11.45|8|4340|3175414
pl-pietrzykowice|PL83|Pietrzykowice|49.7|19.16|8|4339|3089048
it-reana-del-roiale|IT06|Reana del Roiale|46.14|13.22|8|4336|3219998
it-chatillon|IT19|Chatillon|45.75|7.62|8|4334|3178905
it-capannoli|IT16|Capannoli|43.59|10.67|8|4334|3180734
it-campagna-lupia|IT20|Campagna Lupia|45.35|12.1|8|4333|3181062
it-riolo-terme|IT05|Riolo Terme|44.28|11.73|8|4332|3169336
it-vignanello|IT07|Vignanello|42.38|12.28|8|4326|3164354
it-potenza-picena|IT10|Potenza Picena|43.37|13.62|8|4326|3170023
it-misano-adriatico|IT05|Misano Adriatico|43.98|12.7|8|4325|3173363
it-rogoredo-valaperta-rimoldo|IT09|Rogoredo-Valaperta-Rimoldo|45.68|9.33|8|4322|8948803
it-aulla|IT16|Aulla|44.21|9.98|8|4321|3182686
it-mosciano-sant-angelo|IT01|Mosciano Sant'Angelo|42.75|13.89|8|4318|3172535
it-crespano-del-grappa|IT20|Crespano del Grappa|45.83|11.83|8|4315|3177828
it-veduggio-con-colzano|IT09|Veduggio Con Colzano|45.73|9.27|8|4314|6534950
it-cassago-brianza|IT09|Cassago Brianza|45.74|9.29|8|4311|6535346
it-renazzo|IT05|Renazzo|44.77|11.29|8|4307|3169493
it-ortisei|IT17|Ortisei|46.58|11.67|8|4306|3171891
it-collebeato|IT09|Collebeato|45.58|10.21|8|4305|6534539
pl-humniska|PL80|Humniska|49.68|22.05|8|4300|770918
it-genio-civile|IT07|Genio Civile|41.55|12.69|8|4298|8948805
it-fiumicello|IT06|Fiumicello|45.79|13.41|8|4297|6534636
it-montano-lucino|IT09|Montano Lucino|45.78|9.04|8|4296|3174515
it-camporosso|IT08|Camporosso|43.81|7.63|8|4295|3180927
it-san-martino-in-pensilis|IT11|San Martino in Pensilis|41.88|15.02|8|4293|3168008
it-castelvetro-piacentino|IT05|Castelvetro Piacentino|45.1|9.99|8|4293|3179446
it-ravarino|IT05|Ravarino|44.72|11.1|8|4291|3169565
pl-tulowice|PL79|Tułowice|50.6|17.65|8|4290|3083015
it-oggiona-santo-stefano|IT09|Oggiona-Santo Stefano|45.7|8.82|8|4288|6534456
it-arceto|IT05|Arceto|44.62|10.72|8|4285|3182918
pl-kazimierz-biskupi|PL86|Kazimierz Biskupi|52.31|18.17|8|4280|3096400
it-loseto|IT13|Loseto|41.04|16.85|8|4279|3174555
pl-pilawa|PL78|Pilawa|51.96|21.53|8|4278|762223
it-carbonera|IT20|Carbonera|45.69|12.28|8|4276|3180563
it-vestone|IT09|Vestone|45.71|10.4|8|4275|3164482
it-capriano-del-colle|IT09|Capriano del Colle|45.47|10.13|8|4275|6535192
it-porlezza|IT09|Porlezza|46.04|9.13|8|4274|3170141
it-ponte-lambro|IT09|Ponte Lambro|45.83|9.22|8|4269|3170253
it-caraglio|IT12|Caraglio|44.42|7.43|8|4267|3180597
pl-siechnice|PL72|Siechnice|51.03|17.15|8|4264|3086106
it-lipari|IT15|Lipari|38.47|14.95|8|4263|2524379
it-bariano|IT09|Bariano|45.51|9.7|8|4263|6535159
it-carobbio|IT09|Carobbio|45.66|9.83|8|4263|8948806
it-nuova-gibellina|IT15|Nuova Gibellina|37.81|12.87|8|4260|2524614
pl-gilowice|PL83|Gilowice|49.71|19.31|8|4259|3099352
pl-szamocin|PL86|Szamocin|53.03|17.13|8|4258|3083880
it-porto-cesareo|IT13|Porto Cesareo|40.26|17.9|8|4258|3178968
it-cancello-arnone|IT04|Cancello-Arnone|41.07|14.03|8|4256|3180878
it-predazzo|IT17|Predazzo|46.31|11.6|8|4254|3169877
pl-checiny|PL84|Chęciny|50.8|20.46|8|4252|774572
pl-zabno|PL77|Żabno|50.13|20.89|8|4250|754329
it-misinto|IT09|Misinto|45.66|9.08|8|4250|3173351
it-rocca-di-capri-leone|IT15|Rocca di Capri Leone|38.11|14.71|8|4248|2524441
it-monastir|IT14|Monastir|39.38|9.04|8|4246|2524096
it-borgo-stazione|IT10|Borgo Stazione|43.28|13.64|8|4244|8948807
it-capaccio-scalo|IT04|Capaccio Scalo|40.46|15.01|8|4243|8948808
it-san-secondo-parmense|IT05|San Secondo Parmense|44.92|10.23|8|4238|3167737
pl-siepraw|PL77|Siepraw|49.91|19.96|8|4237|3085980
it-tito|IT02|Tito|40.58|15.68|8|4237|3165627
pl-tarnowo-podgorne|PL86|Tarnowo Podgórne|52.47|16.66|8|4235|3083442
pl-wegierska-gorka|PL83|Węgierska Górka|49.61|19.12|8|4233|3082510
it-piazza-roma|IT04|Piazza Roma|40.7|14.54|8|4232|8948809
it-tavarnuzze|IT16|Tavarnuzze|43.71|11.22|8|4228|3165894
it-triuggio|IT09|Triuggio|45.66|9.27|8|4226|3165155
it-felino|IT05|Felino|44.7|10.24|8|4226|3177125
it-cazzago-ex-polo|IT20|Cazzago-Ex Polo|45.44|12.07|8|4226|6692160
it-burago-di-molgora|IT09|Burago di Molgora|45.6|9.38|8|4221|6535146
it-sant-elia-fiumerapido|IT07|Sant'Elia Fiumerapido|41.53|13.86|8|4218|3167337
pl-kleczew|PL86|Kleczew|52.37|18.18|8|4217|3096160
it-borgonuovo|IT05|Borgonuovo|44.44|11.27|8|4217|3181775
it-ussana|IT14|Ussana|39.39|9.07|8|4216|2522821
it-malgrate|IT09|Malgrate|45.85|9.38|8|4216|3174154
it-crevoladossola|IT12|Crevoladossola|46.15|8.3|8|4216|6535558
it-calderino|IT05|Calderino|44.46|11.2|8|4214|8199413
pl-kadzidlo|PL78|Kadzidło|53.23|21.46|8|4210|769835
it-scisciano|IT04|Scisciano|40.91|14.47|8|4209|6535298
it-pizzighettone|IT09|Pizzighettone|45.19|9.79|8|4205|3170597
it-paganica-tempera|IT01|Paganica-Tempera|42.36|13.47|8|4205|3171702
pl-naleczow|PL75|Nałęczów|51.29|22.22|8|4200|764145
pl-bialy-dunajec|PL77|Biały Dunajec|49.37|20.01|8|4200|776080
pl-suloszowa|PL77|Sułoszowa|50.27|19.73|8|4200|3084178
pl-kamieniec-zabkowicki|PL72|Kamieniec Ząbkowicki|50.53|16.88|8|4200|3096795
it-buttapietra|IT20|Buttapietra|45.34|11|8|4199|3181348
pl-czerwiensk|PL76|Czerwieńsk|52.01|15.42|8|4197|3100976
it-montespertoli|IT16|Montespertoli|43.64|11.07|8|4196|3172728
it-parco-leonardo|IT07|Parco Leonardo|41.8|12.3|8|4196|8948810
it-san-lucido|IT03|San Lucido|39.31|16.05|8|4194|2523435
it-delia|IT15|Delia|37.36|13.93|8|4191|2524862
it-mogoro|IT14|Mogoro|39.68|8.78|8|4190|2524116
it-usini|IT14|Usini|40.66|8.54|8|4186|3165019
it-massa-finalese|IT05|Massa Finalese|44.85|11.21|8|4185|8129102
pl-suszec|PL83|Suszec|50.03|18.79|8|4183|3084142
pl-babimost|PL76|Babimost|52.16|15.83|8|4182|3104002
it-monticello-brianza|IT09|Monticello Brianza|45.71|9.32|8|4182|6534829
it-maserada-sul-piave|IT20|Maserada sul Piave|45.75|12.32|8|4181|3218433
it-toscanella|IT05|Toscanella|44.38|11.64|8|4181|8948811
it-grosio|IT09|Grosio|46.3|10.28|8|4179|3175788
it-renate|IT09|Renate|45.72|9.28|8|4177|6534489
it-roe-volciano|IT09|Roè Volciano|45.61|10.49|8|4177|6534769
it-robecco-sul-naviglio|IT09|Robecco sul Naviglio|45.44|8.89|8|4176|3169209
it-san-fermo-della-battaglia|IT09|San Fermo della Battaglia|45.81|9.05|8|4176|6534450
it-scoglitti|IT15|Scoglitti|36.89|14.43|8|4175|2523184
it-passoscuro|IT07|Passoscuro|41.9|12.16|8|4173|6693935
it-san-salvatore|IT08|San Salvatore|44.33|9.35|8|4172|3224724
it-loria-bessica|IT20|Loria Bessica|45.73|11.87|8|4168|3174563
pl-szczucin|PL77|Szczucin|50.31|21.07|8|4166|757388
it-castelgomberto|IT20|Castelgomberto|45.58|11.39|8|4166|3179674
it-morazzone|IT09|Morazzone|45.76|8.83|8|4165|6535111
it-villarosa|IT15|Villarosa|37.59|14.17|8|4164|2522732
it-sutri|IT07|Sutri|42.25|12.22|8|4162|3166010
it-deruta|IT18|Deruta|42.98|12.42|8|4162|3177617
it-san-carlo-condofuri-marina|IT03|San Carlo-Condofuri Marina|37.93|15.87|8|4161|2523514
pl-lipiany|PL87|Lipiany|53|14.97|8|4159|3093350
it-san-polo-d-enza|IT05|San Polo d'Enza|44.63|10.43|8|4158|3167800
it-acquapendente|IT07|Acquapendente|42.74|11.87|8|4158|3183516
it-supersano|IT13|Supersano|40.02|18.24|8|4156|3166024
it-sant-antonino-di-susa|IT12|Sant'Antonino di Susa|45.11|7.27|8|4156|3167390
it-campo-nell-elba|IT16|Campo nell'Elba|42.75|10.23|8|4155|6534703
it-gonnesa|IT14|Gonnesa|39.27|8.47|8|4154|2524589
it-scanzano-jonico|IT02|Scanzano Jonico|40.25|16.7|8|4154|3166974
it-cappella-maggiore|IT20|Cappella Maggiore|45.97|12.36|8|4151|3180662
pl-mirsk|PL72|Mirsk|50.97|15.39|8|4150|3091686
it-cervaro|IT07|Cervaro|41.48|13.9|8|4141|3179013
it-pergola|IT10|Pergola|43.55|12.84|8|4137|3171212
pl-hel|PL82|Hel|54.6|18.8|8|4136|3098030
pl-skaryszew|PL78|Skaryszew|51.31|21.25|8|4135|759151
it-levanto|IT08|Levanto|44.17|9.62|8|4135|3174793
it-ossona|IT09|Ossona|45.51|8.89|8|4134|3171811
it-vighignolo|IT09|Vighignolo|45.5|9.04|8|4134|8948813
it-racines|IT17|Racines|46.87|11.3|8|4128|3169646
it-albese-con-cassano|IT09|Albese Con Cassano|45.79|9.16|8|4127|6534925
it-lallio|IT09|Lallio|45.66|9.63|8|4124|3175230
it-cavallermaggiore|IT12|Cavallermaggiore|44.71|7.69|8|4121|3179325
it-borgia|IT03|Borgia|38.83|16.51|8|4118|2525525
pl-raba-wyzna|PL77|Raba Wyżna|49.57|19.88|8|4116|3087613
it-santa-teresa|IT01|Santa Teresa|42.43|14.16|8|4116|8948814
it-asciano|IT16|Asciano|43.23|11.57|8|4114|3182750
it-senorbi|IT14|Senorbì|39.53|9.13|8|4113|2523159
it-marrubiu|IT14|Marrubiu|39.75|8.64|8|4113|2524246
it-locate-varesino|IT09|Locate Varesino|45.69|8.93|8|4113|3174644
it-merone|IT09|Merone|45.79|9.24|8|4113|6534426
it-minerbe|IT20|Minerbe|45.23|11.35|8|4112|3173408
pl-kalisz-pomorski|PL87|Kalisz Pomorski|53.3|15.91|8|4110|3096873
it-pozzolo-formigaro|IT12|Pozzolo Formigaro|44.8|8.78|8|4110|3169991
it-rizziconi|IT03|Rizziconi|38.41|15.96|8|4108|2523608
it-cupra-marittima|IT10|Cupra Marittima|43.02|13.86|8|4107|3177685
it-mezzago|IT09|Mezzago|45.63|9.44|8|4106|6534947
it-eraclea|IT20|Eraclea|45.58|12.67|8|4104|3177373
it-osteria-grande|IT05|Osteria Grande|44.43|11.52|8|4103|8948815
it-calatabiano|IT15|Calatabiano|37.82|15.23|8|4102|2525459
pl-buczkowice|PL83|Buczkowice|49.73|19.07|8|4102|3102252
it-villanova-mondovi|IT12|Villanova Mondovì|44.35|7.77|8|4101|3164179
pl-markowa|PL80|Markowa|50.03|22.33|8|4100|765188
pl-jodlowa|PL80|Jodłowa|49.87|21.28|8|4100|770036
pl-lipnica-wielka|PL77|Lipnica Wielka|49.47|19.64|8|4100|3093282
it-gambara|IT09|Gambara|45.25|10.29|8|4099|3176343
pl-jelesnia|PL83|Jeleśnia|49.64|19.33|8|4098|3097241
pl-giedlarowa|PL80|Giedlarowa|50.23|22.41|8|4096|772248
pl-ploty|PL87|Płoty|53.8|15.27|8|4093|3088788
it-canonica-d-adda|IT09|Canonica d'Adda|45.58|9.54|8|4089|6534492
pl-zelechow|PL78|Żelechów|51.81|21.9|8|4087|753394
it-faiano|IT04|Faiano|40.66|14.9|8|4087|3177278
it-comun-nuovo|IT09|Comun Nuovo|45.62|9.66|8|4086|3178218
it-calangianus|IT14|Calangianus|40.92|9.19|8|4086|3181240
pl-ilowa|PL76|Iłowa|51.5|15.2|8|4085|3097896
it-santa-lucia-del-mela|IT15|Santa Lucia del Mela|38.14|15.28|8|4084|2523333
it-lacco-ameno|IT04|Lacco Ameno|40.75|13.89|8|4083|3175335
it-caprarola|IT07|Caprarola|42.32|12.24|8|4083|3180635
pl-kowalewo-pomorskie|PL73|Kowalewo Pomorskie|53.15|18.9|8|4081|3094953
it-sardara|IT14|Sardara|39.61|8.82|8|4080|2523229
it-talmassons|IT06|Talmassons|45.93|13.12|8|4076|3165959
it-castellazzo-bormida|IT12|Castellazzo Bormida|44.84|8.58|8|4073|3179640
it-santo-stefano-quisquina|IT15|Santo Stefano Quisquina|37.63|13.49|8|4072|2523247
it-san-martino-siccomario|IT09|San Martino Siccomario|45.16|9.14|8|4072|3168000
it-castrignano-de-greci|IT13|Castrignano De' Greci|40.17|18.3|8|4070|3179382
it-santa-giustina-in-colle|IT20|Santa Giustina in Colle|45.58|11.9|8|4069|3167633
it-san-giovanni-al-natisone|IT06|San Giovanni al Natisone|45.97|13.4|8|4067|3168259
it-montale-05|IT05|Montale|44.57|10.91|8|4066|3173090
it-lampedusa|IT15|Lampedusa|35.5|12.61|8|4065|2524459
it-chiusi-scalo|IT16|Chiusi Scalo|43|11.95|8|4061|9036391
pl-krobia|PL86|Krobia|51.77|16.98|8|4060|3094690
it-roe|IT09|Roè|45.63|10.5|8|4058|8948816
it-condove|IT12|Condove|45.12|7.31|8|4057|3178198
pl-gabin|PL78|Gąbin|52.4|19.74|8|4056|3099619
it-pitigliano|IT16|Pitigliano|43.45|11.93|8|4055|3170614
it-bisuschio|IT09|Bisuschio|45.87|8.87|8|4055|6535091
pl-pszczolki|PL82|Pszczółki|54.17|18.7|8|4053|3087708
it-montecavolo|IT05|Montecavolo|44.63|10.54|8|4051|3172993
it-bozzolo|IT09|Bozzolo|45.1|10.48|8|4049|3181633
it-albairate|IT09|Albairate|45.42|8.94|8|4047|6535143
it-castelraimondo|IT10|Castelraimondo|43.21|13.05|8|4046|3179502
pl-goleszow|PL83|Goleszów|49.74|18.74|8|4045|3098959
it-torre-pellice|IT12|Torre Pellice|44.82|7.22|8|4043|3165427
pl-slawa|PL76|Sława|51.88|16.07|8|4038|3085637
it-tezze|IT20|Tezze|45.69|11.71|8|4037|3165699
it-caltavuturo|IT15|Caltavuturo|37.82|13.89|8|4033|2525445
it-sarroch|IT14|Sarroch|39.07|9.01|8|4032|2523222
pl-nowogrodziec|PL72|Nowogrodziec|51.2|15.4|8|4031|3090551
it-chianchitta-trappitello|IT15|Chianchitta-Trappitello|37.83|15.25|8|4029|8948818
it-fontanella|IT09|Fontanella|45.47|9.8|8|4028|3176809
pl-biala-piska|PL85|Biała Piska|53.61|22.06|8|4027|776178
it-sarteano|IT16|Sarteano|42.99|11.86|8|4026|3167109
it-lagosanto|IT05|Lagosanto|44.76|12.14|8|4026|3175248
pl-serock|PL78|Serock|52.51|21.07|8|4023|759470
it-naturno|IT17|Naturno|46.65|11|8|4023|3172367
it-mongrando|IT12|Mongrando|45.53|8.01|8|4022|3173141
it-sulbiate|IT09|Sulbiate|45.64|9.43|8|4021|6534949
it-san-pietro-a-maida|IT03|San Pietro a Maida|38.85|16.34|8|4019|2523389
it-montopoli|IT16|Montopoli|43.67|10.75|8|4019|3172650
it-cetraro-marina|IT03|Cetraro Marina|39.52|15.93|8|4019|9036392
it-montemesola|IT13|Montemesola|40.57|17.34|8|4016|3172838
pl-dobrodzien|PL79|Dobrodzień|50.73|18.45|8|4014|3100342
it-cursi|IT13|Cursi|40.15|18.32|8|4013|3177669
it-loreggia|IT20|Loreggia|45.6|11.95|8|4010|3174577
it-racines-17|IT17|Racines|46.88|11.38|8|4010|6534784
it-one|IT20|Onè|45.78|11.87|8|4009|8948819
pl-celestynow|PL78|Celestynów|52.06|21.39|8|4007|774641
it-massalengo-motta-vigana|IT09|Massalengo-Motta Vigana|45.26|9.49|8|4004|6535715
it-civate|IT09|Civate|45.83|9.34|8|4003|6535347
it-campo-calabro|IT03|Campo Calabro|38.22|15.66|8|4003|6535655
it-fonni|IT14|Fonni|40.12|9.25|8|4002|3176832
pl-cmolas|PL80|Cmolas|50.3|21.74|8|4000|774058
pl-baniocha|PL78|Baniocha|52.02|21.14|8|4000|776440
pl-plaza|PL77|Płaza|50.1|19.46|8|4000|3088866
pl-osiek-nad-notecia|PL86|Osiek nad Notecią|53.12|17.29|8|4000|3089891
it-marina-di-pisa|IT16|Marina di Pisa|43.67|10.27|8|4000|3173927
it-vago|IT20|Vago|45.42|11.13|8|4000|11072712
it-borgo-ticino|IT12|Borgo Ticino|45.69|8.6|8|3997|3181748
pl-przeciszow|PL77|Przeciszów|50.01|19.38|8|3996|3088011
it-canneto-sull-oglio|IT09|Canneto sull'Oglio|45.15|10.38|8|3992|3180805
it-boffalora-sopra-ticino|IT09|Boffalora Sopra Ticino|45.47|8.83|8|3992|3181945
it-rapolla|IT02|Rapolla|40.97|15.67|8|3989|3169591
it-casazza|IT09|Casazza|45.75|9.91|8|3989|3179984
it-castel-morrone|IT04|Castel Morrone|41.12|14.35|8|3988|6534730
it-stresa|IT12|Stresa|45.88|8.54|8|3985|3166101
it-pramaggiore|IT20|Pramaggiore|45.82|12.74|8|3985|3217965
it-santa-lucia-16|IT16|Santa Lucia|43.88|10.7|8|3985|8948820
it-ponte-dell-olio|IT05|Ponte dell'Olio|44.87|9.64|8|3984|3170274
pl-wielopole-skrzynskie|PL80|Wielopole Skrzyńskie|49.95|21.61|8|3982|755855
it-paladina|IT09|Paladina|45.73|9.61|8|3982|6535781
it-meolo|IT20|Meolo|45.62|12.45|8|3978|3173580
it-agnone|IT11|Agnone|41.81|14.38|8|3978|3183424
it-san-brancato|IT02|San Brancato|40.26|16.26|8|3978|8948821
it-gorgo-al-monticano|IT20|Gorgo al Monticano|45.79|12.55|8|3977|3217941
it-castronno|IT09|Castronno|45.75|8.81|8|3976|3179374
pl-sokolow-malopolski|PL80|Sokołów Małopolski|50.23|22.12|8|3975|758633
pl-skoki|PL86|Skoki|52.67|17.16|8|3972|3085781
it-trivero-prativero-ponzone|IT12|Trivero-Prativero-Ponzone|45.66|8.17|8|3970|3165152
it-cotignola|IT05|Cotignola|44.39|11.94|8|3970|3177876
it-saint-vincent|IT19|Saint-Vincent|45.75|7.65|8|3969|3168712
pl-witaszyce|PL86|Witaszyce|51.94|17.56|8|3967|3081839
it-grignasco|IT12|Grignasco|45.68|8.34|8|3967|3175818
pl-ropa|PL77|Ropa|49.59|21.04|8|3959|760347
pl-drzewica|PL74|Drzewica|51.45|20.48|8|3958|772915
it-assoro|IT15|Assoro|37.62|14.42|8|3958|2525651
pl-wierzbica|PL78|Wierzbica|51.25|21.08|8|3956|755810
it-modigliana|IT05|Modigliana|44.16|11.79|8|3953|3173329
pl-strzebin|PL83|Strzebiń|50.62|18.9|8|3951|3084444
it-nereto|IT01|Nereto|42.82|13.82|8|3951|3172311
it-barge|IT12|Barge|44.73|7.32|8|3950|3182356
it-buttrio|IT06|Buttrio|46.01|13.33|8|3947|3181345
it-san-fratello|IT15|San Fratello|38.02|14.6|8|3942|2523487
it-tresigallo-final-di-rero|IT05|Tresigallo-Final di Rero|44.82|11.89|8|3942|3165222
it-piumazzo|IT05|Piumazzo|44.55|11.07|8|3940|3170604
it-vedelago|IT20|Vedelago|45.69|12.02|8|3939|3164656
it-centallo|IT12|Centallo|44.5|7.59|8|3939|3179167
it-gonars|IT06|Gonars|45.9|13.24|8|3938|3176003
it-castromediano|IT13|Castromediano|40.33|18.18|8|3937|6621145
it-tramonti|IT04|Tramonti|40.69|14.64|8|3935|3165327
pl-wojcieszow|PL72|Wojcieszów|50.95|15.92|8|3933|3081653
it-ballabio|IT09|Ballabio|45.9|9.42|8|3932|3182455
it-castel-d-ario|IT09|Castel d'Ario|45.19|10.97|8|3931|3179724
pl-osielsko|PL73|Osielsko|53.19|18.08|8|3930|3089881
it-villar-perosa|IT12|Villar Perosa|44.92|7.25|8|3930|3164145
it-pomarico|IT02|Pomarico|40.53|16.53|8|3930|3170350
it-loreto-aprutino|IT01|Loreto Aprutino|42.43|13.98|8|3930|3174565
it-budduso|IT14|Buddusò|40.58|9.26|8|3928|3181451
pl-chmielnik|PL84|Chmielnik|50.61|20.75|8|3926|774504
it-edolo|IT09|Edolo|46.18|10.33|8|3926|3177435
pl-jastarnia|PL82|Jastarnia|54.7|18.68|8|3925|3097421
it-basaldella|IT06|Basaldella|46.03|13.22|8|3923|3219982
it-livorno-ferraris|IT12|Livorno Ferraris|45.28|8.08|8|3919|3174655
it-casalserugo|IT20|Casalserugo|45.32|11.91|8|3919|3180166
it-madone|IT09|Madone|45.65|9.55|8|3919|6534971
it-moglia|IT09|Moglia|44.94|10.91|8|3918|3173317
it-baveno|IT12|Baveno|45.91|8.5|8|3918|3182262
it-bojon-lova|IT20|Bojon-Lova|45.34|12.08|8|3914|8948822
pl-swierklany-gorne|PL83|Świerklany Górne|50.03|18.59|8|3912|3084029
it-grunuovo-campomaggiore-san-luca|IT07|Grunuovo-Campomaggiore San Luca|41.27|13.81|8|3912|8948823
it-calvenzano|IT09|Calvenzano|45.5|9.6|8|3911|3181150
it-custonaci|IT15|Custonaci|38.08|12.69|8|3910|2524870
it-vigarano-mainarda|IT05|Vigarano Mainarda|44.84|11.49|8|3910|3164383
it-mercatale-san-quirico|IT16|Mercatale-San Quirico|44.04|11.15|8|3910|8948824
it-cattolica-eraclea|IT15|Cattolica Eraclea|37.44|13.39|8|3909|2525054
it-moretta|IT12|Moretta|44.76|7.54|8|3909|3172604
it-san-ferdinando|IT03|San Ferdinando|38.48|15.92|8|3908|2523498
it-vigone|IT12|Vigone|44.84|7.5|8|3907|3164321
it-novafeltria|IT05|Novafeltria|43.89|12.29|8|3906|3172195
pl-tarczyn|PL78|Tarczyn|51.98|20.83|8|3904|757071
it-bova-marina|IT03|Bova Marina|37.94|15.92|8|3901|2525511
pl-niedrzwica-duza|PL75|Niedrzwica Duża|51.11|22.39|8|3900|764000
pl-hyzne|PL80|Hyżne|49.92|22.18|8|3900|770833
pl-koscielisko|PL77|Kościelisko|49.29|19.89|8|3900|3095140
pl-spytkowice|PL77|Spytkowice|50|19.51|8|3898|3085069
it-vertemate-con-minoprio|IT09|Vertemate Con Minoprio|45.73|9.07|8|3897|3164506
it-fontanellato|IT05|Fontanellato|44.88|10.18|8|3897|3176808
it-san-benedetto-dei-marsi|IT01|San Benedetto dei Marsi|42.01|13.62|8|3896|3168549
pl-jankowice-rybnickie|PL83|Jankowice Rybnickie|50.04|18.55|8|3895|3097651
it-pietramelara|IT04|Pietramelara|41.27|14.19|8|3894|3170792
it-bormio|IT09|Bormio|46.47|10.37|8|3894|3181730
it-occhieppo-inferiore|IT12|Occhieppo Inferiore|45.55|8.02|8|3893|3172131
pl-malogoszcz|PL84|Małogoszcz|50.81|20.26|8|3890|765313
it-volpago-del-montello|IT20|Volpago del Montello|45.78|12.12|8|3888|3163827
pl-bystra|PL83|Bystra|49.76|19.06|8|3887|3101987
it-mazzarrone|IT15|Mazzarrone|37.09|14.56|8|3887|6535329
it-bolladello-peveranza|IT09|Bolladello-Peveranza|45.69|8.85|8|3885|8948825
it-cocquio|IT09|Cocquio|45.86|8.69|8|3883|3178521
it-brancaleone|IT03|Brancaleone|37.96|16.1|8|3882|2525505
it-vasanello|IT07|Vasanello|42.42|12.35|8|3881|3164682
it-cigliano|IT12|Cigliano|45.31|8.02|8|3881|3178709
it-maletto|IT15|Maletto|37.83|14.86|8|3877|2524322
pl-peczniew|PL74|Pęczniew|51.8|18.72|8|3871|3089298
pl-ujscie|PL86|Ujście|53.05|16.73|8|3869|3082838
it-sernaglia-della-battaglia|IT20|Sernaglia della Battaglia|45.87|12.13|8|3869|3166693
it-sellia-marina|IT03|Sellia Marina|38.89|16.75|8|3867|6535319
it-francavilla-di-sicilia|IT15|Francavilla di Sicilia|37.9|15.14|8|3866|2524707
pl-borzecin|PL77|Borzęcin|50.07|20.71|8|3865|775423
it-orte|IT07|Orte|42.46|12.39|8|3865|3171898
it-roverbella|IT09|Roverbella|45.27|10.77|8|3864|3168865
it-cittiglio|IT09|Cittiglio|45.9|8.67|8|3861|3178611
it-agordo|IT20|Agordo|46.28|12.04|8|3861|3183420
pl-targanice|PL77|Targanice|49.81|19.32|8|3860|3083492
it-castiglione-della-pescaia|IT16|Castiglione della Pescaia|42.77|10.88|8|3860|3179418
it-strongoli|IT03|Strongoli|39.27|17.05|8|3857|2522990
pl-nowe-miasto-nad-pilica|PL78|Nowe Miasto nad Pilicą|51.62|20.58|8|3856|763659
it-torrenova|IT15|Torrenova|38.09|14.68|8|3854|2522900
pl-porabka|PL83|Porąbka|49.82|19.22|8|3852|3088290
it-vietri-sul-mare|IT04|Vietri sul Mare|40.67|14.73|8|3852|3164385
it-asolo|IT20|Asolo|45.79|11.92|8|3852|3182732
pl-mikolajki|PL85|Mikołajki|53.8|21.57|8|3851|764777
pl-podkowa-lesna|PL78|Podkowa Leśna|52.12|20.73|8|3844|761878
it-cene|IT09|Cene|45.78|9.83|8|3843|3179175
it-fossalta-di-piave|IT20|Fossalta di Piave|45.64|12.51|8|3842|3176646
pl-szczekociny|PL83|Szczekociny|50.63|19.83|8|3841|3083814
it-spotorno|IT08|Spotorno|44.23|8.42|8|3841|3166228
it-roncello|IT09|Roncello|45.6|9.45|8|3841|6534490
it-decimoputzu|IT14|Decimoputzu|39.34|8.91|8|3840|2524864
it-pontecurone|IT12|Pontecurone|44.96|8.93|8|3839|3170285
pl-okonek|PL86|Okonek|53.54|16.85|8|3833|3090245
it-castelnuovo-vomano|IT01|Castelnuovo Vomano|42.63|13.85|8|3833|8948826
it-suisio|IT09|Suisio|45.66|9.5|8|3831|6535183
it-raldon|IT20|Raldon|45.35|11.04|8|3830|3169624
it-san-pellegrino-terme|IT09|San Pellegrino Terme|45.83|9.67|8|3828|3167875
it-pont-saint-martin|IT19|Pont-Saint-Martin|45.6|7.79|8|3828|3170190
it-lesignano-de-bagni|IT05|Lesignano de'Bagni|44.64|10.3|8|3825|3174836
it-cassola|IT20|Cassola|45.73|11.8|8|3825|6534241
pl-naklo|PL83|Nakło|50.44|18.91|8|3824|3091154
it-montelibretti|IT07|Montelibretti|42.14|12.74|8|3824|6535046
it-sogliano-cavour|IT13|Sogliano Cavour|40.15|18.2|8|3823|3166457
pl-bransk|PL81|Brańsk|52.74|22.84|8|3822|775359
it-san-polo|IT05|San Polo|44.89|10.36|8|3820|8199414
it-massa-fiscaglia|IT05|Massa Fiscaglia|44.81|12.01|8|3819|3173763
it-casciago|IT09|Casciago|45.83|8.78|8|3808|6535744
it-casarile|IT09|Casarile|45.32|9.1|8|3807|3179836
it-sassoferrato|IT10|Sassoferrato|43.43|12.86|8|3806|3167068
it-liscate|IT09|Liscate|45.48|9.41|8|3803|3174692
it-carpino|IT13|Carpino|41.84|15.86|8|3802|3180428
it-padenghe-sul-garda|IT09|Padenghe sul Garda|45.51|10.52|8|3801|3171748
pl-tarnow-opolski|PL79|Tarnów Opolski|50.58|18.08|8|3800|3083441
pl-polanka-wielka|PL77|Polanka Wielka|49.99|19.33|8|3800|3088493
pl-opatowek|PL86|Opatówek|51.74|18.22|8|3800|3090066
it-villanova-d-asti|IT12|Villanova d'Asti|44.94|7.94|8|3798|3164183
it-vaiano-cremasco|IT09|Vaiano Cremasco|45.37|9.59|8|3798|3164971
it-chiaravalle-centrale|IT03|Chiaravalle Centrale|38.68|16.41|8|3795|2525009
it-bulgarograsso|IT09|Bulgarograsso|45.75|9.01|8|3794|6534412
pl-wola-zarczycka|PL80|Wola Żarczycka|50.29|22.25|8|3793|755090
pl-zarki-77|PL77|Żarki|50.08|19.35|8|3793|3080675
it-greve-in-chianti|IT16|Greve in Chianti|43.59|11.32|8|3792|3175833
it-campo-di-carne|IT07|Campo di Carne|41.55|12.64|8|3792|3180981
it-mesero|IT09|Mesero|45.5|8.86|8|3792|6534946
it-paderno-d-adda|IT09|Paderno d'Adda|45.68|9.44|8|3791|3171738
it-cernusco-lombardone|IT09|Cernusco Lombardone|45.69|9.4|8|3789|6535693
it-gazzaniga|IT09|Gazzaniga|45.79|9.83|8|3788|3176254
pl-swierklaniec|PL83|Świerklaniec|50.44|18.94|8|3786|3084033
it-santa-maria|IT04|Santa Maria|40.3|14.95|8|3784|3167551
it-riccia|IT11|Riccia|41.48|14.83|8|3784|3169430
it-baricella|IT05|Baricella|44.65|11.54|8|3783|3182348
it-castions|IT06|Castions|45.97|12.8|8|3782|3179389
pl-lubomia|PL83|Lubomia|50.04|18.31|8|3779|3092867
it-salve|IT13|Salve|39.86|18.29|8|3778|2523539
it-castello-d-argile|IT05|Castello d'Argile|44.68|11.3|8|3778|3179597
it-gallicano-nel-lazio|IT07|Gallicano nel Lazio|41.86|12.84|8|3776|3176377
pl-chybie|PL83|Chybie|49.9|18.83|8|3775|3101467
it-costa-masnaga|IT09|Costa Masnaga|45.77|9.28|8|3775|6535349
pl-andrespol|PL74|Andrespol|51.73|19.64|8|3773|3104116
pl-przedborz|PL74|Przedbórz|51.09|19.87|8|3765|3087994
it-valcanneto|IT07|Valcanneto|41.95|12.16|8|3764|8948827
it-sant-andrea-pizzone-ciamprisco|IT04|Sant'Andrea-Pizzone-Ciamprisco|41.15|14.03|8|3763|3178737
it-rivergaro|IT05|Rivergaro|44.92|9.6|8|3762|3169243
it-ceranesi|IT08|Ceranesi|44.51|8.89|8|3762|6534768
it-manerba-del-garda|IT09|Manerba del Garda|45.55|10.55|8|3761|6534534
it-castelnuovo-di-porto|IT07|Castelnuovo di Porto|42.12|12.51|8|3760|3179521
pl-kepice|PL82|Kępice|54.24|16.89|8|3756|3096353
pl-barwice|PL87|Barwice|53.74|16.36|8|3756|3103780
pl-jejkowice|PL83|Jejkowice|50.11|18.47|8|3753|3097272
pl-gieraltowice|PL83|Gierałtowice|50.22|18.73|8|3752|3099371
it-vescovato|IT09|Vescovato|45.17|10.16|8|3750|3164492
it-battaglia-terme|IT20|Battaglia Terme|45.29|11.78|8|3750|3182278
it-valledolmo|IT15|Valledolmo|37.75|13.83|8|3747|2522804
it-vicchio|IT16|Vicchio|43.93|11.46|8|3747|3164422
it-castelsardo|IT14|Castelsardo|40.91|8.71|8|3747|3179470
pl-leba|PL82|Łeba|54.76|17.56|8|3744|3093749
pl-prochowice|PL72|Prochowice|51.27|16.37|8|3743|3088096
it-bolzano-vicentino|IT20|Bolzano Vicentino|45.6|11.62|8|3742|3181910
it-villaputzu|IT14|Villaputzu|39.44|9.58|8|3737|2522734
it-borgo-san-giacomo|IT09|Borgo San Giacomo|45.35|9.97|8|3737|3181755
it-san-michele-al-tagliamento|IT20|San Michele al Tagliamento|45.76|12.99|8|3735|3167962
it-aquino|IT07|Aquino|41.49|13.71|8|3735|3182937
it-soci|IT16|Soci|43.73|11.81|8|3733|3166462
it-assisi|IT18|Asyż;Assisi;Assisi|43.07|12.62|8|3732|3182722
pl-osno-lubuskie|PL76|Ośno Lubuskie|52.45|14.88|8|3730|3089832
it-reggello|IT16|Reggello|43.68|11.53|8|3729|3169526
pl-roczyny|PL77|Roczyny|49.85|19.32|8|3728|3087144
it-bassano-romano|IT07|Bassano Romano|42.22|12.19|8|3728|3182295
it-bellinzago-lombardo|IT09|Bellinzago Lombardo|45.54|9.45|8|3722|6535144
it-quistello|IT09|Quistello|45.01|10.98|8|3720|3169656
it-san-floriano-olmi|IT20|San Floriano-Olmi|45.67|12.33|8|3720|8948828
it-fossignano|IT07|Fossignano|41.59|12.56|8|3718|8948829
it-valledoria|IT14|Valledoria|40.93|8.82|8|3713|6534816
it-cantello|IT09|Cantello|45.82|8.9|8|3712|6535096
it-taino|IT09|Taino|45.76|8.62|8|3706|3165975
it-zibido-san-giacomo|IT09|Zibido San Giacomo|45.36|9.11|8|3705|3163872
it-balsorano|IT01|Balsorano|41.81|13.56|8|3705|6534802
it-parco-scizzo-parchitello|IT13|Parco Scizzo-Parchitello|41.07|16.99|8|3705|8948830
it-campo-san-martino|IT20|Campo San Martino|45.55|11.83|8|3703|3180919
pl-rytro|PL77|Rytro|49.49|20.67|8|3700|759815
pl-radgoszcz|PL77|Radgoszcz|50.21|21.11|8|3700|760804
pl-kroscienko-wyzne|PL80|Krościenko Wyżne|49.68|21.83|8|3700|767479
pl-czemierniki|PL75|Czemierniki|51.67|22.64|8|3700|773808
pl-besko|PL80|Besko|49.59|21.95|8|3700|776214
pl-kielczow|PL72|Kiełczów|51.14|17.18|8|3700|3096292
pl-jugow|PL72|Jugów|50.63|16.52|8|3700|3097043
it-san-luca|IT03|San Luca|38.15|16.07|8|3699|2523436
it-casola-di-napoli|IT04|Casola di Napoli|40.7|14.53|8|3699|3179832
it-sanguinetto|IT20|Sanguinetto|45.19|11.14|8|3697|3168182
it-gravedona-san-gregorio|IT09|Gravedona-San Gregorio|46.15|9.3|8|3697|3175869
it-germignaga|IT09|Germignaga|45.99|8.72|8|3697|6535105
it-roccalumera|IT15|Roccalumera|37.98|15.39|8|3696|2523601
pl-pruchnik|PL80|Pruchnik|49.91|22.52|8|3694|761255
it-grizzana-morandi|IT05|Grizzana Morandi|44.26|11.15|8|3694|3175807
it-castel-gandolfo|IT07|Castel Gandolfo|41.75|12.65|8|3694|3179680
it-spoltore|IT01|Spoltore|42.46|14.14|8|3693|3166235
pl-jedlnia-letnisko|PL78|Jedlnia-Letnisko|51.43|21.34|8|3692|770162
it-vermezzo|IT09|Vermezzo|45.4|8.98|8|3690|3164541
it-alzate-brianza|IT09|Alzate Brianza|45.77|9.18|8|3690|6535114
it-sovizzo|IT20|Sovizzo|45.53|11.45|8|3690|6535587
it-brendola|IT20|Brendola|45.48|11.44|8|3688|3181572
it-zugliano-terenzano-cargnacco|IT06|Zugliano-Terenzano-Cargnacco|46.01|13.22|8|3687|3165794
it-asiago|IT20|Asiago|45.88|11.51|8|3683|3182744
it-covo|IT09|Covo|45.5|9.77|8|3682|3177866
it-cupello|IT01|Cupello|42.07|14.67|8|3670|3177692
it-uggiate-trevano|IT09|Uggiate Trevano|45.82|8.96|7|3668|3165063
it-ca-tiepolo|IT20|Ca' Tiepolo|44.95|12.34|7|3666|3179361
pl-byczyna|PL79|Byczyna|51.11|18.21|7|3665|3102019
it-istrana|IT20|Istrana|45.68|12.1|7|3665|3175398
it-bivona|IT15|Bivona|37.62|13.44|7|3661|2525545
it-deliceto|IT13|Deliceto|41.22|15.38|7|3660|3177629
it-dovera|IT09|Dovera|45.36|9.54|7|3659|3177490
it-cortemaggiore|IT05|Cortemaggiore|44.99|9.93|7|3659|3177977
pl-jablonowo-pomorskie|PL73|Jabłonowo Pomorskie|53.39|19.16|7|3658|3097808
pl-skrzyszow|PL77|Skrzyszów|49.99|21.06|7|3656|759007
it-bogliasco|IT08|Bogliasco|44.38|9.07|7|3656|3181943
it-arcole|IT20|Arcole|45.36|11.29|7|3654|3182907
it-mathi|IT12|Mathi|45.26|7.54|7|3653|3173714
it-serracapriola|IT13|Serracapriola|41.81|15.16|7|3652|3166680
it-rolo|IT05|Rolo|44.88|10.86|7|3650|3169072
it-casalbuttano|IT09|Casalbuttano|45.25|9.96|7|3650|3180242
it-budrio-05|IT05|Budrio|44.1|12.34|7|3650|8948831
pl-kargowa|PL76|Kargowa|52.07|15.86|7|3649|3096640
pl-nowa-wies|PL77|Nowa Wieś|49.91|19.22|7|3648|3090759
it-castelvetro-di-modena|IT05|Castelvetro di Modena|44.5|10.95|7|3648|3179447
it-castions-di-strada|IT06|Castions di Strada|45.91|13.18|7|3647|3179387
it-fossacesia|IT01|Fossacesia|42.24|14.48|7|3644|3176652
it-salvaterra|IT05|Salvaterra|44.6|10.77|7|3643|3168608
it-olmedo|IT14|Olmedo|40.65|8.38|7|3643|3172042
it-manoppello-scalo|IT01|Manoppello Scalo|42.31|14.05|7|3641|8948832
it-falciano-del-massico|IT04|Falciano del Massico|41.16|13.95|7|3640|6535631
it-basiano|IT09|Basiano|45.58|9.46|7|3639|6534467
it-sant-angelo-in-vado|IT10|Sant'Angelo in Vado|43.67|12.42|7|3638|3167442
pl-skala|PL77|Skała|50.23|19.85|7|3635|3085867
pl-toszek|PL83|Toszek|50.45|18.52|7|3633|3083263
it-porretta-terme|IT05|Porretta Terme|44.16|10.97|7|3632|3170131
it-sarcedo|IT20|Sarcedo|45.7|11.53|7|3631|3167138
it-san-calogero|IT03|San Calogero|38.57|16.02|7|3630|2523516
it-caprino-veronese|IT20|Caprino Veronese|45.6|10.8|7|3629|3180611
it-oppido-lucano|IT02|Oppido Lucano|40.76|15.99|7|3624|3171994
it-monticelli|IT04|Monticelli|40.65|15.02|7|3622|3172688
it-ponderano|IT12|Ponderano|45.54|8.06|7|3622|6535682
pl-michalowo|PL81|Michałowo|53.03|23.61|7|3621|764936
it-subbiano|IT16|Subbiano|43.58|11.87|7|3620|3166053
it-colonna|IT07|Colonna|41.83|12.75|7|3620|3178269
it-siliqua|IT14|Siliqua|39.3|8.81|7|3618|2523104
pl-malomice|PL76|Małomice|51.56|15.45|7|3617|3092402
it-vicovaro|IT07|Vicovaro|42.02|12.9|7|3617|3164394
it-cupramontana|IT10|Cupramontana|43.45|13.11|7|3617|3177684
it-carsoli|IT01|Carsoli|42.1|13.09|7|3617|3180400
it-breno|IT09|Breno|45.96|10.31|7|3617|3181569
it-nizza-di-sicilia|IT15|Nizza di Sicilia|37.99|15.41|7|3615|2524003
it-solarolo|IT09|Solarolo|45.55|10.55|7|3614|8948833
it-garda|IT20|Garda|45.58|10.72|7|3611|3176320
pl-sompolno|PL86|Sompolno|52.39|18.5|7|3610|3085158
it-bonorva|IT14|Bonorva|40.42|8.77|7|3610|3181875
it-monticelli-brusati|IT09|Monticelli Brusati|45.63|10.1|7|3610|6534737
pl-krajenka|PL86|Krajenka|53.3|16.99|7|3609|3094813
pl-tworog|PL83|Tworóg|50.53|18.72|7|3607|3082931
it-bastiglia|IT05|Bastiglia|44.73|11|7|3606|3182286
it-agnadello|IT09|Agnadello|45.45|9.55|7|3605|3183431
it-bono|IT14|Bono|40.41|9.03|7|3604|3181879
it-allumiere|IT07|Allumiere|42.16|11.9|7|3603|3183265
it-tregnago|IT20|Tregnago|45.51|11.16|7|3601|3165262
it-san-pietro-in-lama|IT13|San Pietro in Lama|40.31|18.13|7|3600|3167818
it-garino|IT12|Garino|44.97|7.62|7|3600|8948834
it-sermide|IT09|Sermide|45|11.29|7|3599|3166697
it-pignola|IT02|Pignola|40.57|15.78|7|3599|3170717
it-sperone|IT04|Sperone|40.95|14.61|7|3599|6535303
it-muro-lucano|IT02|Muro Lucano|40.75|15.49|7|3598|3172436
it-romagnano-sesia|IT12|Romagnano Sesia|45.63|8.39|7|3596|3169064
it-annunziata|IT04|Annunziata|41.12|14.37|7|3596|8948835
it-miggiano|IT13|Miggiano|39.96|18.31|7|3595|2524160
it-villa-d-agri|IT02|Villa d'Agri|40.35|15.83|7|3595|8948836
pl-czarny-dunajec|PL77|Czarny Dunajec|49.44|19.85|7|3594|3101114
it-san-paolo-09|IT09|San Paolo|45.37|10.02|7|3593|3167896
pl-kosina|PL80|Kosina|50.07|22.33|7|3590|768039
pl-koniakow|PL83|Koniaków|49.55|18.95|7|3584|3095332
it-fiesso-umbertiano|IT20|Fiesso Umbertiano|44.96|11.61|7|3584|3177016
pl-rymanow|PL80|Rymanów|49.58|21.87|7|3583|759843
it-airasca|IT12|Airasca|44.92|7.48|7|3583|3183380
pl-golkowice|PL83|Gołkowice|49.91|18.51|7|3582|3098938
it-ardore-marina|IT03|Ardore Marina|38.17|16.2|7|3580|2525684
it-campolongo-maggiore-liettoli|IT20|Campolongo Maggiore Liettoli|45.34|12.02|7|3578|3219176
it-bagnatica|IT09|Bagnatica|45.66|9.78|7|3578|6535158
it-fossoli|IT05|Fossoli|44.82|10.89|7|3578|8629152
pl-skorcz|PL82|Skórcz|53.79|18.53|7|3564|3085766
pl-mieszkowice|PL87|Mieszkowice|52.79|14.49|7|3562|3091861
it-isorella|IT09|Isorella|45.31|10.32|7|3561|3175408
pl-miloslaw|PL86|Miłosław|52.2|17.49|7|3560|3091757
pl-mszana|PL83|Mszana|49.97|18.53|7|3559|3091315
it-quarona|IT12|Quarona|45.76|8.27|7|3558|3169714
it-givoletto|IT12|Givoletto|45.16|7.5|7|3557|6535274
it-montemaggiore-belsito|IT15|Montemaggiore Belsito|37.85|13.76|7|3556|2524069
it-bellocchi|IT10|Bellocchi|43.8|13.01|7|3555|3182214
pl-gorki-wielkie|PL83|Górki Wielkie|49.78|18.83|7|3554|3098815
it-monastier-di-treviso|IT20|Monastier di Treviso|45.66|12.42|7|3554|3173182
pl-szczuczyn|PL81|Szczuczyn|53.56|22.29|7|3552|757386
it-sant-eufemia-d-aspromonte|IT03|Sant'Eufemia d'Aspromonte|38.26|15.86|7|3552|2523266
pl-halinow|PL78|Halinów|52.23|21.36|7|3551|771150
it-prignano-sulla-secchia|IT05|Prignano sulla Secchia|44.44|10.69|7|3551|3169823
it-gaglianico|IT12|Gaglianico|45.54|8.08|7|3549|3176432
it-bianco|IT03|Bianco|38.09|16.15|7|3543|2525558
it-casirate-d-adda|IT09|Casirate d'Adda|45.5|9.57|7|3543|3179837
it-maniace|IT15|Maniace|37.88|14.8|7|3543|6534815
it-gossolengo|IT05|Gossolengo|45|9.62|7|3542|3175973
pl-mnich|PL83|Mnich|49.89|18.81|7|3541|3091605
it-rivignano|IT06|Rivignano|45.88|13.04|7|3541|3169238
it-pian-camuno|IT09|Pian Camuno|45.84|10.14|7|3541|3171017
it-montereale-valcellina|IT06|Montereale Valcellina|46.15|12.65|7|3541|3172787
it-piazza-caduti|IT09|Piazza Caduti|45.71|9.5|7|3541|8948838
it-bomporto|IT05|Bomporto|44.73|11.04|7|3540|3181903
pl-skepe|PL73|Skępe|52.87|19.36|7|3539|3085802
pl-wieprz-83|PL83|Wieprz|49.65|19.18|7|3535|3082193
it-vigonovo|IT20|Vigonovo|45.39|12.01|7|3535|3164320
it-orsago|IT20|Orsago|45.93|12.43|7|3533|3218705
it-ischitella|IT13|Ischitella|41.9|15.9|7|3531|3175452
it-collesalvetti|IT16|Collesalvetti|43.59|10.48|7|3530|3178349
it-ponte-di-piave|IT20|Ponte di Piave|45.72|12.46|7|3529|3170266
it-val-della-torre|IT12|Val della Torre|45.16|7.45|7|3529|6534322
it-cava-manara|IT09|Cava Manara|45.14|9.11|7|3526|3179305
it-oppido-mamertina|IT03|Oppido Mamertina|38.29|15.98|7|3525|6535657
it-medole|IT09|Medole|45.33|10.51|7|3522|3173657
pl-lubicz-gorny|PL73|Lubicz Górny|53.03|18.77|7|3520|7535493
it-marina-di-davoli|IT03|Marina di Davoli|38.66|16.55|7|3519|8948840
it-trevignano-romano|IT07|Trevignano Romano|42.16|12.24|7|3515|3165205
it-cellatica|IT09|Cellatica|45.58|10.18|7|3515|6535194
it-monta|IT12|Montà|44.81|7.95|7|3512|3173120
it-invorio|IT12|Invorio|45.76|8.49|7|3510|3175492
pl-wojnicz|PL77|Wojnicz|49.96|20.84|7|3509|755390
it-vidor|IT20|Vidor|45.87|12.05|7|3509|3164388
it-vallelunga-pratameno|IT15|Vallelunga Pratameno|37.68|13.83|7|3508|2522801
it-casier|IT20|Casier|45.64|12.29|7|3508|3219079
pl-poronin|PL77|Poronin|49.34|20|7|3507|761437
it-faggiano|IT13|Faggiano|40.42|17.39|7|3507|3177286
it-castel-del-piano|IT16|Castel del Piano|42.89|11.54|7|3507|3179715
pl-chrzanow-75|PL75|Chrzanów|50.77|22.6|7|3506|774304
it-godega|IT20|Godega|45.93|12.4|7|3506|3176023
it-urago-d-oglio|IT09|Urago d'Oglio|45.52|9.87|7|3506|6534561
it-sorbara|IT05|Sorbara|44.75|11.01|7|3505|3166380
it-alia|IT15|Alia|37.78|13.71|7|3504|2525746
it-cavajon-veronese|IT20|Cavajon Veronese|45.54|10.77|7|3502|3179334
pl-krasne|PL80|Krasne|50.06|22.09|7|3500|767653
pl-klaj|PL77|Kłaj|49.99|20.3|7|3500|769135
pl-blizne|PL80|Blizne|49.75|21.97|7|3500|775840
pl-jemielnica|PL79|Jemielnica|50.55|18.38|7|3500|3097233
pl-kroscienko-nad-dunajcem|PL77|Krościenko nad Dunajcem|49.44|20.43|7|3500|6565267
it-orsogna|IT01|Orsogna|42.22|14.28|7|3499|3171905
it-ghemme|IT12|Ghemme|45.6|8.42|7|3499|3176176
it-dicomano|IT16|Dicomano|43.89|11.52|7|3493|3177588
it-pescina|IT01|Pescina|42.02|13.65|7|3492|3171141
it-nuvolento|IT09|Nuvolento|45.55|10.39|7|3491|3172133
it-cerreto-d-esi|IT10|Cerreto d'Esi|43.32|12.99|7|3491|3179037
pl-unislaw|PL73|Unisław|53.21|18.39|7|3490|3082785
pl-kowal|PL73|Kowal|52.53|19.15|7|3490|3094981
it-verolavecchia|IT09|Verolavecchia|45.33|10.05|7|3489|3164530
it-dongo|IT09|Dongo|46.13|9.28|7|3489|3177526
it-offlaga|IT09|Offlaga|45.39|10.12|7|3487|3172103
it-mortegliano|IT06|Mortegliano|45.95|13.17|7|3487|3172555
it-crocetta-nogare|IT20|Crocetta-Nogarè|45.83|12.03|7|3486|8948841
pl-kazimierz-dolny|PL75|Kazimierz Dolny|51.32|21.96|7|3485|769345
pl-kock|PL75|Kock|51.64|22.44|7|3484|768861
it-monte-san-biagio|IT07|Monte San Biagio|41.35|13.35|7|3481|3172760
it-piobesi-torinese|IT12|Piobesi Torinese|44.77|7.62|7|3478|3170678
it-alife|IT04|Alife|41.33|14.33|7|3477|3183273
it-santa-maria-nuova|IT10|Santa Maria Nuova|43.49|13.32|7|3476|3167526
it-marina-di-ravenna|IT05|Marina di Ravenna|44.49|12.28|7|3476|3173926
it-marano-marchesato|IT03|Marano Marchesato|39.31|16.17|7|3474|2524290
it-egna|IT17|Egna|46.32|11.27|7|3474|3177431
it-norma|IT07|Norma|41.59|12.97|7|3473|3172204
it-saracena|IT03|Saracena|39.78|16.16|7|3469|2523233
it-cuccurano|IT10|Cuccurano|43.79|12.96|7|3469|3177728
it-marina-di-ragusa|IT15|Marina di Ragusa|36.79|14.55|7|3468|2524263
it-bolsena|IT07|Bolsena|42.64|11.99|7|3468|3181917
it-sergnano|IT09|Sergnano|45.43|9.7|7|3467|3166708
pl-chmielnik-80|PL80|Chmielnik|49.97|22.15|7|3466|774505
it-cizzago-comezzano|IT09|Cizzago-Comezzano|45.47|9.96|7|3465|3178236
it-agugliano|IT10|Agugliano|43.54|13.39|7|3465|3183411
it-giavera-del-montello|IT20|Giavera del Montello|45.79|12.17|7|3462|3176129
it-vada|IT16|Vada|43.35|10.46|7|3461|3164994
it-gualtieri|IT05|Gualtieri|44.9|10.63|7|3461|3175720
it-sangano|IT12|Sangano|45.03|7.45|7|3459|3168350
it-scano-al-brembo|IT09|Scano al Brembo|45.72|9.61|7|3458|6534517
it-medesano|IT05|Medesano|44.76|10.14|7|3456|3173664
it-pantelleria|IT15|Pantelleria|36.83|11.95|7|3455|2523890
pl-kobiernice|PL83|Kobiernice|49.85|19.22|7|3455|3095964
it-faloppio|IT09|Faloppio|45.81|8.96|7|3455|6534473
it-polizzi-generosa|IT15|Polizzi Generosa|37.81|14|7|3454|2523736
it-villafranca-padovana|IT20|Villafranca Padovana|45.49|11.79|7|3452|6535021
pl-pogwizdow|PL83|Pogwizdów|49.8|18.6|7|3449|3088535
pl-rybarzowice|PL83|Rybarzowice|49.73|19.1|7|3448|3086608
it-piano-di-coreglia-ghivizzano|IT16|Piano di Coreglia-Ghivizzano|44.03|10.52|7|3447|3176158
it-montepulciano|IT16|Montepulciano|43.1|11.79|7|3446|3172794
it-santa-eufemia-lamezia|IT03|Santa Eufemia Lamezia|38.92|16.25|7|3443|2523265
it-realmonte|IT15|Realmonte|37.31|13.46|7|3443|2523636
it-polesella|IT20|Polesella|44.96|11.75|7|3443|3170397
it-monticelli-d-ongina|IT05|Monticelli d'Ongina|45.09|9.93|7|3443|3172689
it-buttigliera-alta|IT12|Buttigliera Alta|45.07|7.43|7|3443|3181347
it-torricella|IT13|Torricella|40.36|17.5|7|3442|3165403
it-fagnano-castello|IT03|Fagnano Castello|39.57|16.06|7|3439|2524805
pl-zloczew|PL74|Złoczew|51.42|18.6|7|3439|3080101
pl-rajcza|PL83|Rajcza|49.51|19.11|7|3438|3087401
it-forno-canavese|IT12|Forno Canavese|45.34|7.59|7|3438|3176687
it-delianuova|IT03|Delianuova|38.24|15.92|7|3436|2524861
pl-tenczynek|PL77|Tenczynek|50.12|19.61|7|3436|3083410
it-grantorto|IT20|Grantorto|45.6|11.73|7|3435|3175885
it-mombretto|IT09|Mombretto|45.42|9.37|7|3435|8948842
it-rubano|IT20|Rubano|45.43|11.79|7|3434|3168827
it-dogliani|IT12|Dogliani|44.53|7.95|7|3433|3177558
it-bienno|IT09|Bienno|45.94|10.29|7|3433|3182041
it-piadena|IT09|Piadena|45.13|10.37|7|3432|3171055
it-arcade|IT20|Arcade|45.78|12.22|7|3430|3182923
pl-skrzyszow-83|PL83|Skrzyszów|49.95|18.49|7|3429|3085668
it-gagliano-castelferrato|IT15|Gagliano Castelferrato|37.71|14.54|7|3427|2524686
it-cingoli|IT10|Cingoli|43.38|13.21|7|3427|3178673
it-paderno-franciacorta|IT09|Paderno Franciacorta|45.59|10.08|7|3423|3171736
it-san-paolo-bel-sito|IT04|San Paolo Bel Sito|40.91|14.55|7|3422|3167889
it-castelmassa|IT20|Castelmassa|45.02|11.32|7|3421|3179557
pl-swierklany-dolne|PL83|Świerklany Dolne|50.02|18.58|7|3420|3084030
it-spezzano-della-sila|IT03|Spezzano della Sila|39.3|16.34|7|3419|2523023
pl-strumien|PL83|Strumień|49.92|18.77|7|3419|3084483
it-dubino|IT09|Dubino|46.17|9.43|7|3418|3177466
it-falze-signoressa|IT20|Falzè-Signoressa|45.75|12.11|7|3417|3218762
pl-kotlin|PL86|Kotlin|51.92|17.65|7|3416|3095013
it-sieci|IT16|Sieci|43.79|11.39|7|3416|6621384
it-antessano|IT04|Antessano|40.73|14.78|7|3416|8948843
it-susegana|IT20|Susegana|45.86|12.26|7|3414|3166013
it-pizzoli|IT01|Pizzoli|42.44|13.3|7|3413|3170590
it-moliterno|IT02|Moliterno|40.24|15.87|7|3412|3173220
it-portopalo-di-capo-passero|IT15|Portopalo di Capo Passero|36.68|15.13|7|3411|2523703
it-collesano|IT15|Collesano|37.92|13.94|7|3409|2524964
pl-wierzawice|PL80|Wierzawice|50.24|22.45|7|3408|755823
it-bormida-genepro|IT08|Bormida-Genepro|44.39|8.2|7|3407|8948844
it-cherasco|IT12|Cherasco|44.64|7.86|7|3406|3178899
it-cappelle-sul-tavo|IT01|Cappelle sul Tavo|42.48|14.11|7|3406|3180659
it-san-giacomo|IT17|San Giacomo|46.46|11.33|7|3404|8948845
it-scilla|IT03|Scilla|38.25|15.72|7|3402|2523187
pl-mazancowice|PL83|Mazańcowice|49.86|18.98|7|3401|3092162
it-forino|IT04|Forino|40.86|14.73|7|3401|3176749
pl-radoszyce|PL84|Radoszyce|51.07|20.26|7|3400|760745
pl-lososina-dolna|PL77|Łososina Dolna|49.75|20.63|7|3400|765957
pl-brzoza-krolewska|PL80|Brzóza Królewska|50.24|22.33|7|3400|775098
pl-zernica|PL83|Żernica|50.25|18.62|7|3400|3080271
pl-warta|PL74|Warta|51.71|18.62|7|3400|3082587
pl-balin|PL77|Balin|50.17|19.38|7|3400|3103892
it-remanzacco|IT06|Remanzacco|46.09|13.32|7|3399|3169502
it-piglio|IT07|Piglio|41.83|13.13|7|3399|3170723
pl-gozdnica|PL76|Gozdnica|51.44|15.1|7|3398|3098583
it-cisliano|IT09|Cisliano|45.44|8.99|7|3398|3178639
it-massanzago-ca-baglioni-san-dono|IT20|Massanzago-Ca' Baglioni-San Dono|45.56|12.01|7|3397|6534622
pl-tarnogrod|PL75|Tarnogród|50.36|22.74|7|3396|757029
it-san-vito|IT14|San Vito|39.44|9.54|7|3396|2523241
it-peschici|IT13|Peschici|41.95|16.02|7|3396|3171157
it-noha|IT13|Noha|40.15|18.17|7|3396|3172229
it-cucciago|IT09|Cucciago|45.74|9.09|7|3395|6535121
pl-tyczyn|PL80|Tyczyn|49.96|22.03|7|3393|756485
it-tromello|IT09|Tromello|45.21|8.87|7|3393|3165140
it-bellante-stazione|IT01|Bellante Stazione|42.71|13.84|7|3393|8948846
it-pernate|IT12|Pernate|45.46|8.68|7|3391|3171200
it-montalto-dora|IT12|Montalto Dora|45.49|7.86|7|3391|3173081
pl-spytkowice-77|PL77|Spytkowice|49.58|19.83|7|3390|3085070
it-riese-pio-x|IT20|Riese Pio X|45.73|11.92|7|3389|3169414
it-san-gregorio-magno|IT04|San Gregorio Magno|40.66|15.4|7|3383|3168189
it-giano-dell-umbria|IT18|Giano dell'Umbria|42.83|12.58|7|3383|3176145
pl-jeziorany|PL85|Jeziorany|53.98|20.75|7|3382|770078
it-camporeale|IT15|Camporeale|37.89|13.1|7|3382|2525415
pl-kolonowskie|PL79|Kolonowskie|50.65|18.38|7|3382|3095421
it-piedimonte-etneo|IT15|Piedimonte Etneo|37.81|15.18|7|3381|2523793
it-san-vigilio|IT09|San Vigilio|45.61|10.19|7|3380|8948847
it-san-giusto-canavese|IT12|San Giusto Canavese|45.32|7.81|7|3379|3168201
it-levata|IT09|Levata|45.13|10.77|7|3377|8948848
it-pace-del-mela|IT15|Pace del Mela|38.18|15.31|7|3376|6535667
it-cianciana|IT15|Cianciana|37.52|13.43|7|3375|2524999
pl-golancz|PL86|Gołańcz|52.94|17.3|7|3375|3099016
it-san-gemini|IT18|San Gemini|42.61|12.55|7|3375|3168348
it-bari-sardo|IT14|Bari Sardo|39.84|9.65|7|3374|2525595
pl-wieliszew|PL78|Wieliszew|52.45|20.97|7|3373|755886
it-manta|IT12|Manta|44.62|7.49|7|3372|3174054
pl-tuliszkow|PL86|Tuliszków|52.08|18.3|7|3371|3083017
pl-haczow|PL80|Haczów|49.66|21.9|7|3370|771165
it-san-biagio-platani|IT15|San Biagio Platani|37.51|13.53|7|3370|2523519
pl-rzgow|PL74|Rzgów|51.66|19.49|7|3370|7302565
pl-mrozy|PL78|Mrozy|52.17|21.8|7|3368|764292
it-caorso|IT05|Caorso|45.05|9.87|7|3368|3180748
it-ronco-briantino|IT09|Ronco Briantino|45.67|9.41|7|3367|6535149
it-nuvolera|IT09|Nuvolera|45.53|10.37|7|3365|6535200
pl-przeclaw|PL87|Przecław|53.37|14.47|7|3362|3088006
pl-alwernia|PL77|Alwernia|50.06|19.54|7|3362|3104127
it-tolve|IT02|Tolve|40.69|16.02|7|3361|3165582
it-pavone-canavese|IT12|Pavone Canavese|45.44|7.85|7|3361|3171358
it-ronco-all-adige|IT20|Ronco All'Adige|45.34|11.24|7|3360|3169004
it-citta-della-pieve|IT18|Città della Pieve|42.96|12.01|7|3360|3178620
it-san-martino-in-strada|IT09|San Martino in Strada|45.27|9.53|7|3360|6535371
it-giorgilorio|IT13|Giorgilorio|40.39|18.15|7|3360|6621154
it-berbenno-di-valtellina|IT09|Berbenno di Valtellina|46.17|9.75|7|3358|3182173
it-cairate|IT09|Cairate|45.69|8.87|7|3357|3181263
it-veternigo|IT20|Veternigo|45.52|12.06|7|3356|3219101
pl-belk|PL83|Bełk|50.13|18.72|7|3353|3103696
it-porto-fuori|IT05|Porto Fuori|44.41|12.25|7|3353|3170088
it-carpiano|IT09|Carpiano|45.34|9.27|7|3352|3180444
it-lido-di-fermo|IT10|Lido di Fermo|43.21|13.78|7|3352|8948849
pl-nekla|PL86|Nekla|52.36|17.41|7|3351|3091089
it-castrignano-del-capo|IT13|Castrignano del Capo|39.83|18.35|7|3350|2525077
it-sonnino|IT07|Sonnino|41.42|13.25|7|3350|3166394
it-africo-vecchio|IT03|Africo Vecchio|38.07|15.98|7|3349|2525768
pl-zakroczym|PL78|Zakroczym|52.43|20.61|7|3347|754069
it-monte-san-savino|IT16|Monte San Savino|43.33|11.73|7|3347|3172750
it-auronzo|IT20|Auronzo|46.56|12.42|7|3347|3182671
it-asso|IT09|Asso|45.86|9.27|7|3347|3182720
pl-nedza|PL83|Nędza|50.16|18.31|7|3344|3091095
pl-lubraniec|PL73|Lubraniec|52.54|18.83|7|3344|3092818
it-magreta|IT05|Magreta|44.6|10.8|7|3344|3174235
it-rignano-sull-arno|IT16|Rignano sull'Arno|43.72|11.45|7|3343|3169392
it-poggio-mirteto|IT07|Poggio Mirteto|42.27|12.69|7|3343|3170456
pl-piasek|PL83|Piasek|50.01|18.95|7|3342|3089238
it-pieve-di-cadore|IT20|Pieve di Cadore|46.42|12.36|7|3342|3170754
it-marchirolo|IT09|Marchirolo|45.95|8.83|7|3342|6535109
it-parmezzana-calzana|IT09|Parmezzana Calzana|45.63|10.1|7|3341|8948850
it-ciminna|IT15|Ciminna|37.9|13.56|7|3340|2524989
it-andrano|IT13|Andrano|39.99|18.38|7|3339|2525714
it-san-vito-romano|IT07|San Vito Romano|41.88|12.98|7|3337|3167179
it-spongano|IT13|Spongano|40.02|18.37|7|3335|3166232
it-bovino|IT13|Bovino|41.25|15.34|7|3335|3181644
it-lograto|IT09|Lograto|45.48|10.06|7|3333|3174632
it-rogno|IT09|Rogno|45.86|10.13|7|3333|6535179
it-picerno|IT02|Picerno|40.64|15.64|7|3330|3170866
it-oschiri|IT14|Oschiri|40.72|9.1|7|3327|3171861
it-saccolongo|IT20|Saccolongo|45.4|11.75|7|3326|3168732
it-castellucchio|IT09|Castellucchio|45.15|10.65|7|3326|3179570
pl-gromnik|PL77|Gromnik|49.84|20.96|7|3325|771374
pl-rakoniewice|PL86|Rakoniewice|52.14|16.27|7|3322|3087383
it-venetico-marina|IT15|Venetico Marina|38.22|15.37|7|3322|9036393
pl-piecki|PL85|Piecki|53.76|21.34|7|3320|762361
it-certosa-di-pavia|IT09|Certosa di Pavia|45.25|9.13|7|3320|3179020
it-carobbio-degli-angeli|IT09|Carobbio degli Angeli|45.67|9.83|7|3317|6534493
it-roccabernarda|IT03|Roccabernarda|39.13|16.86|7|3316|2523604
it-rovereto-05|IT05|Rovereto|44.83|10.95|7|3316|3168855
it-masone|IT08|Masone|44.5|8.72|7|3316|3173780
it-borghetto-lodigiano|IT09|Borghetto Lodigiano|45.21|9.5|7|3316|3181835
it-san-michele-di-ganzaria|IT15|San Michele di Ganzaria|37.28|14.43|7|3311|2523416
it-castello-di-godego|IT20|Castello di Godego|45.69|11.88|7|3311|3179584
it-morano-calabro|IT03|Morano Calabro|39.84|16.14|7|3310|2524056
pl-gorzkowice|PL74|Gorzkowice|51.22|19.6|7|3310|3098735
it-soragna|IT05|Soragna|44.93|10.12|7|3308|3166386
it-pompiano|IT09|Pompiano|45.43|9.99|7|3307|3170332
it-tortorici|IT15|Tortorici|38.03|14.82|7|3306|2522885
it-mirabello|IT05|Mirabello|44.82|11.46|7|3306|3173382
it-sotto-il-monte-giovanni-xxiii|IT09|Sotto il Monte Giovanni XXIII|45.71|9.5|7|3305|3166330
it-maslianico|IT09|Maslianico|45.84|9.05|7|3305|3173787
pl-wyry|PL83|Wyry|50.13|18.9|7|3304|3081161
it-cascine-la-croce|IT16|Cascine-La Croce|43.73|10.61|7|3304|8948851
pl-moszczenica|PL77|Moszczenica|49.74|21.09|7|3302|764343
it-altavilla-irpina|IT04|Altavilla Irpina|41.01|14.78|7|3302|3183171
it-ragalna|IT15|Ragalna|37.63|14.95|7|3302|6535330
it-marano-sul-panaro|IT05|Marano sul Panaro|44.46|10.97|7|3301|3174016
pl-szczercow|PL74|Szczerców|51.33|19.11|7|3300|3083788
it-casette-d-ete|IT10|Casette d'Ete|43.25|13.68|7|3299|8948852
pl-zwierzyniec|PL75|Zwierzyniec|50.61|22.98|7|3297|753020
pl-strykow|PL74|Stryków|51.9|19.61|7|3297|3084464
pl-cisiec|PL83|Cisiec|49.59|19.11|7|3296|3101289
pl-garbatka-letnisko|PL78|Garbatka-Letnisko|51.48|21.61|7|3295|772372
it-masate|IT09|Masate|45.57|9.46|7|3295|6534945
pl-konczyce-male|PL83|Kończyce Małe|49.86|18.63|7|3294|3095336
it-uggiano-la-chiesa|IT13|Uggiano la Chiesa|40.1|18.45|7|3294|3165065
it-taverna|IT03|Taverna|39.43|16.23|7|3292|8948853
it-esine|IT09|Esine|45.93|10.25|7|3289|3177346
it-teulada|IT14|Teulada|38.97|8.77|7|3288|2522941
it-pieve|IT20|Pieve|45.54|11.83|7|3286|8948854
pl-lasin|PL73|Łasin|53.52|19.09|7|3285|3093906
it-santa-teresa-gallura|IT14|Santa Teresa Gallura|41.24|9.19|7|3283|3167359
it-tione-di-trento|IT17|Tione di Trento|46.04|10.73|7|3281|3165649
it-san-valentino|IT06|San Valentino|45.79|13.41|7|3277|3167223
pl-gostyn-83|PL83|Gostyń|50.11|18.88|7|3276|3098626
it-pontelongo|IT20|Pontelongo|45.25|12.03|7|3274|3170250
it-castione-della-presolana|IT09|Castione della Presolana|45.91|10.06|7|3273|3179390
it-banchette|IT12|Banchette|45.45|7.86|7|3273|6535806
it-riva-presso-chieri|IT12|Riva Presso Chieri|44.98|7.87|7|3272|3169256
it-caltabellotta|IT15|Caltabellotta|37.58|13.22|7|3267|2525451
it-biandronno|IT09|Biandronno|45.81|8.71|7|3267|3182069
pl-chociwel|PL87|Chociwel|53.47|15.33|7|3266|3101697
it-san-salvatore-monferrato|IT12|San Salvatore Monferrato|44.99|8.57|7|3266|3167753
it-punta-marina|IT05|Punta Marina|44.44|12.29|7|3264|3169755
it-pont-canavese|IT12|Pont-Canavese|45.42|7.6|7|3264|3170316
pl-zblewo|PL82|Zblewo|53.93|18.32|7|3263|3080476
it-le-casine-perignano-spinelli|IT16|Le Casine-Perignano-Spinelli|43.6|10.58|7|3263|3166249
it-prato-perillo|IT04|Prato Perillo|40.4|15.53|7|3263|8948856
it-san-gimignano|IT16|San Gimignano|43.47|11.03|7|3261|3168320
it-recoaro-terme|IT20|Recoaro Terme|45.7|11.22|7|3259|3169536
it-dello|IT09|Dello|45.42|10.08|7|3259|3177628
it-mileto|IT03|Mileto|38.61|16.07|7|3258|2524151
it-torre-del-mangano|IT09|Torre del Mangano|45.25|9.13|7|3255|3165454
it-barga|IT16|Barga|44.07|10.48|7|3255|3182358
pl-inwald|PL77|Inwałd|49.86|19.39|7|3254|3097869
pl-dobrzyca|PL86|Dobrzyca|51.87|17.6|7|3254|3100280
pl-leszno-78|PL78|Leszno|52.26|20.59|7|3253|766373
it-marta|IT07|Marta|42.53|11.92|7|3253|3173861
it-levate|IT09|Levate|45.63|9.62|7|3253|6535173
it-orte-scalo|IT07|Orte Scalo|42.43|12.41|7|3251|9036394
it-villafranca-piemonte|IT12|Villafranca Piemonte|44.79|7.51|7|3247|3164239
it-tribano|IT20|Tribano|45.21|11.84|7|3246|3165195
it-piobesi-torinese-12|IT12|Piobesi Torinese|44.93|7.61|7|3241|6535413
pl-nieporet|PL78|Nieporęt|52.43|21.03|7|3239|763901
it-roccafranca|IT09|Roccafranca|45.46|9.91|7|3239|3169175
it-gioiosa-marea|IT15|Gioiosa Marea|38.17|14.9|7|3238|2524604
pl-kazmierz|PL86|Kaźmierz|52.51|16.58|7|3235|3096392
it-serramazzoni|IT05|Serramazzoni|44.43|10.79|7|3232|3166665
pl-biala-rawska|PL74|Biała Rawska|51.81|20.47|7|3231|776172
pl-maszewo|PL87|Maszewo|53.5|15.06|7|3231|3092197
it-sabbio-chiese|IT09|Sabbio Chiese|45.66|10.42|7|3231|3168759
it-castelnovo|IT20|Castelnovo|45.62|11.46|7|3229|8948857
pl-czarna-woda|PL82|Czarna Woda|53.84|18.1|7|3227|3101170
it-bosisio-parini|IT09|Bosisio Parini|45.8|9.29|7|3223|3181677
it-travedona-monate|IT09|Travedona Monate|45.8|8.67|7|3222|3165296
pl-luzna|PL77|Łużna|49.71|21.05|7|3221|765673
it-villa-bartolomea|IT20|Villa Bartolomea|45.15|11.35|7|3221|3164303
it-pedavena|IT20|Pedavena|46.04|11.88|7|3221|3171338
pl-debnica-kaszubska|PL82|Dębnica Kaszubska|54.38|17.16|7|3220|3100553
it-castel-frentano|IT01|Castel Frentano|42.2|14.36|7|3220|3179683
pl-bojszowy|PL83|Bojszowy|50.06|19.1|7|3219|3103004
pl-bielany-wroclawskie|PL72|Bielany Wrocławskie|51.04|16.97|7|3219|3103477
it-san-vito-di-leguzzano|IT20|San Vito di Leguzzano|45.68|11.39|7|3218|3167180
it-cartigliano|IT20|Cartigliano|45.71|11.7|7|3218|6535580
it-costabissara|IT20|Costabissara|45.58|11.49|7|3217|3177912
it-valdisotto|IT09|Valdisotto|46.43|10.36|7|3217|6534733
it-borgo-santa-maria|IT10|Borgo Santa Maria|43.88|12.8|7|3216|3181752
pl-lobzenica|PL86|Łobżenica|53.26|17.26|7|3211|3093150
it-san-piero-in-bagno|IT05|San Piero in Bagno|43.86|11.98|7|3210|3167868
it-africo-nuovo|IT03|Africo Nuovo|38.05|16.13|7|3210|6534810
it-zugliano|IT20|Zugliano|45.73|11.52|7|3209|6535588
it-zapponeta|IT13|Zapponeta|41.46|15.96|7|3206|3163904
pl-pyzdry|PL86|Pyzdry|52.17|17.69|7|3203|3087617
pl-przyszowice|PL83|Przyszowice|50.25|18.75|7|3203|3087773
it-san-zenone-al-lambro|IT09|San Zenone al Lambro|45.33|9.36|7|3203|3167160
pl-kraczkowa|PL80|Kraczkowa|50.04|22.17|7|3200|767720
pl-lubien|PL77|Lubień|49.72|19.98|7|3200|3092964
pl-henrykow|PL72|Henryków|50.65|17.01|7|3200|3098015
it-colombella|IT18|Colombella|43.15|12.48|7|3199|8948859
it-san-giovanni-suergiu|IT14|San Giovanni Suergiu|39.11|8.52|7|3198|2523456
it-ora|IT17|Ora|46.35|11.3|7|3198|3171993
pl-cmielow|PL84|Ćmielów|50.89|21.51|7|3194|774069
it-san-cesario-sul-panaro|IT05|San Cesario sul Panaro|44.56|11.04|7|3193|3168483
it-raddusa|IT15|Raddusa|37.48|14.54|7|3192|2523656
it-bettola|IT05|Bettola|44.78|9.61|7|3187|3182104
pl-kanczuga|PL80|Kańczuga|49.98|22.41|7|3186|769591
it-santo-stefano-bonaldo|IT20|Santo Stefano-Bonaldo|45.37|11.33|7|3185|3181901
it-petrignano|IT18|Petrignano|43.1|12.53|7|3184|3171097
it-sant-omobono-terme|IT09|Sant'Omobono Terme|45.81|9.54|7|3184|6534514
it-samugheo|IT14|Samugheo|39.95|8.94|7|3183|2523530
pl-zagorzyce|PL80|Zagórzyce|50.02|21.68|7|3182|754174
it-capizzi|IT15|Capizzi|37.85|14.48|7|3182|2525387
pl-slesin|PL86|Ślesin|52.37|18.31|7|3182|3085578
it-borghetto|IT10|Borghetto|43.6|13.29|7|3181|3181843
pl-dobiegniew|PL76|Dobiegniew|52.97|15.75|7|3179|3100400
it-castellana-sicula|IT15|Castellana Sicula|37.79|14.04|7|3178|2525093
it-menaggio|IT09|Menaggio|46.02|9.24|7|3178|3173598
it-tavernelle|IT18|Tavernelle|43|12.15|7|3177|3165881
it-torre-de-passeri|IT01|Torre de' Passeri|42.24|13.93|7|3174|3165453
it-donnalucata|IT15|Donnalucata|36.76|14.64|7|3172|2524835
it-montecalvoli|IT16|Montecalvoli|43.69|10.67|7|3171|3173013
it-roteglia|IT05|Roteglia|44.48|10.69|7|3171|8948860
it-carrubazza-motta|IT15|Carrubazza-Motta|37.55|15.11|7|3170|8948861
pl-miejska-gorka|PL86|Miejska Górka|51.66|16.96|7|3169|3091957
it-calascibetta|IT15|Calascibetta|37.59|14.27|7|3167|2525461
it-mussolente|IT20|Mussolente|45.78|11.81|7|3166|6535012
it-montecelio|IT07|Montecelio|42.02|12.74|7|3165|3172978
pl-niemce|PL75|Niemce|51.36|22.64|7|3161|763945
it-acquasparta|IT18|Acquasparta|42.69|12.54|7|3161|3183508
pl-wloszakowice|PL86|Włoszakowice|51.93|16.36|7|3159|3081701
it-piancastagnaio|IT16|Piancastagnaio|42.85|11.69|7|3158|3171016
pl-piaski|PL86|Piaski|51.88|17.07|7|3157|3089217
it-calcinaia|IT16|Calcinaia|43.68|10.62|7|3157|3181227
it-montello|IT09|Montello|45.67|9.81|7|3156|6535175
pl-miedzybrodzie-bialskie|PL83|Międzybrodzie Bialskie|49.79|19.2|7|3154|3091988
it-san-bartolomeo|IT07|San Bartolomeo|41.48|13.86|7|3153|8948862
it-sordio|IT09|Sordio|45.34|9.36|7|3149|6535372
it-mulazzano|IT09|Mulazzano|45.37|9.4|7|3145|6535717
it-magliano-de-marsi|IT01|Magliano De'Marsi|42.09|13.36|7|3144|3174261
it-aci-bonaccorsi|IT15|Aci Bonaccorsi|37.6|15.11|7|3143|2525793
it-torre-di-mosto|IT20|Torre di Mosto|45.69|12.7|7|3143|3165448
it-focene|IT07|Focene|41.81|12.21|7|3143|6693932
it-s-p-in-palazzi|IT16|S.P. in Palazzi|43.33|10.51|7|3141|8948863
it-pieris|IT06|Pieris|45.81|13.45|7|3140|3170827
pl-syrynia|PL83|Syrynia|50.02|18.35|7|3138|3083907
it-sale-marasino|IT09|Sale Marasino|45.71|10.11|7|3138|3168678
it-sambruson|IT20|Sambruson|45.41|12.1|7|3138|3219169
pl-aleksandrow|PL75|Aleksandrów|50.47|22.89|7|3135|776755
it-volturara-irpina|IT04|Volturara Irpina|40.88|14.92|7|3135|3163955
it-starza-vecchia|IT04|Starza Vecchia|40.89|14.4|7|3135|8948864
it-carru|IT12|Carrù|44.48|7.87|7|3134|3180405
pl-laskowa|PL77|Laskowa|49.76|20.45|7|3133|766734
it-millesimo|IT08|Millesimo|44.37|8.2|7|3132|3173410
it-cepagatti|IT01|Cepagatti|42.37|14.07|7|3131|3179150
pl-kobylin|PL86|Kobylin|51.72|17.23|7|3130|3095931
it-san-possidonio|IT05|San Possidonio|44.87|10.98|7|3129|6535602
pl-czyzowice|PL83|Czyżowice|49.98|18.4|7|3128|3100891
it-limana|IT20|Limana|46.1|12.19|7|3128|3219568
pl-zabnica|PL83|Żabnica|49.58|19.16|7|3120|3081036
it-villamassargia|IT14|Villamassargia|39.27|8.64|7|3119|2522748
it-vizzolo-predabissi|IT09|Vizzolo Predabissi|45.36|9.35|7|3118|6534951
pl-glinojeck|PL78|Glinojeck|52.82|20.29|7|3117|772107
it-pradamano|IT06|Pradamano|46.03|13.3|7|3115|3219973
it-corcagnano|IT05|Corcagnano|44.72|10.3|7|3115|9036395
pl-szynwald|PL77|Szynwałd|49.97|21.12|7|3114|757135
pl-baborow|PL79|Baborów|50.16|17.99|7|3114|3103989
it-fenegro|IT09|Fenegrò|45.7|9|7|3114|6534930
it-pedemonte-20|IT20|Pedemonte|45.5|10.92|7|3111|8555928
pl-niemcza|PL72|Niemcza|50.72|16.84|7|3110|3090967
it-parona|IT20|Parona|45.48|10.94|7|3110|3171449
it-marcheno|IT09|Marcheno|45.71|10.21|7|3110|3174002
it-carre|IT20|Carrè|45.75|11.46|7|3110|6535006
pl-jaworzynka|PL83|Jaworzynka|49.54|18.87|7|3109|3097327
it-romans-d-isonzo|IT06|Romans d'Isonzo|45.89|13.44|7|3109|3169053
it-stiava|IT16|Stiava|43.9|10.32|7|3109|6544065
pl-czarnowasy|PL79|Czarnowąsy|50.73|17.9|7|3108|3101128
it-oriolo-romano|IT07|Oriolo Romano|42.16|12.14|7|3108|3171947
it-vandoies|IT17|Vandoies|46.82|11.72|7|3108|6534795
it-cavalese|IT17|Cavalese|46.29|11.46|7|3107|3179333
it-vicarello|IT16|Vicarello|43.61|10.47|7|3106|3164423
pl-rzyki|PL77|Rzyki|49.81|19.4|7|3105|3086391
it-manciano|IT16|Manciano|42.59|11.52|7|3104|3174112
it-quart|IT19|Quart|45.74|7.42|7|3103|3169712
it-valgreghentino|IT09|Valgreghentino|45.78|9.41|7|3103|6535362
it-diamante|IT03|Diamante|39.68|15.82|7|3101|2524856
it-goro|IT05|Goro|44.85|12.3|7|3101|3175980
pl-stara-wies|PL80|Stara Wieś|49.72|22|7|3100|758371
pl-kamienica|PL77|Kamienica|49.58|20.35|7|3100|769697
pl-domaradz|PL80|Domaradz|49.79|21.95|7|3100|773040
pl-dobra|PL77|Dobra|49.72|20.25|7|3100|773165
pl-tokarnia|PL77|Tokarnia|49.73|19.87|7|3100|3083349
pl-malczyce|PL72|Malczyce|51.22|16.49|7|3100|3092468
pl-zalesie-gorne|PL78|Zalesie Górne|52.03|21.04|7|3099|753955
it-pattada|IT14|Pattada|40.58|9.11|7|3098|3171376
it-tribiano|IT09|Tribiano|45.41|9.38|7|3095|3165194
it-cogollo-del-cengio|IT20|Cogollo del Cengio|45.78|11.43|7|3095|3178476
it-lido-dei-pini|IT07|Lido dei Pini|41.54|12.59|7|3094|8581482
it-gaggi|IT15|Gaggi|37.86|15.22|7|3093|2524688
it-tollo|IT01|Tollo|42.35|14.32|7|3093|3165585
it-ravina|IT17|Ravina|46.04|11.11|7|3093|8948866
it-buguggiate|IT09|Buguggiate|45.78|8.81|7|3092|6535094
it-viggiu|IT09|Viggiù|45.87|8.91|7|3091|3164373
it-vallese|IT20|Vallese|45.33|11.09|7|3091|3164818
it-san-mauro|IT16|San Mauro|43.79|11.12|7|3091|3167985
pl-zabrzeg|PL83|Zabrzeg|49.92|18.94|7|3090|3080984
it-bagni-di-lucca|IT16|Bagni di Lucca|44.01|10.55|7|3090|3182538
it-porto-azzurro|IT16|Porto Azzurro|42.77|10.4|7|3088|3170107
pl-piszczac|PL75|Piszczac|51.98|23.38|7|3087|762118
it-marzano-appio|IT04|Marzano Appio|41.32|14.05|7|3087|3173827
it-valleggia|IT08|Valleggia|44.28|8.43|7|3086|8948867
pl-turza-slaska|PL83|Turza Śląska|49.97|18.44|7|3085|3082966
pl-trzebownisko|PL80|Trzebownisko|50.08|22.04|6|3084|756688
it-san-felice-del-benaco|IT09|San Felice del Benaco|45.58|10.55|6|3081|3168392
it-sale|IT12|Sale|44.98|8.81|6|3080|3168682
pl-kunow|PL84|Kunów|50.96|21.28|6|3078|767020
it-villafrati|IT15|Villafrati|37.91|13.48|6|3076|2522760
pl-krasnobrod|PL75|Krasnobród|50.55|23.21|6|3075|767619
it-monticello|IT09|Monticello|45.71|9.31|6|3072|8948868
it-villafranca-in-lunigiana|IT16|Villafranca in Lunigiana|44.3|9.95|6|3070|3164240
it-volano|IT17|Volano|45.92|11.06|6|3068|3163989
it-mondolfo|IT10|Mondolfo|43.75|13.1|6|3068|3173164
it-pratantico-indicatore|IT16|Pratantico-Indicatore|43.48|11.81|6|3067|3169932
it-alvignano|IT04|Alvignano|41.24|14.34|6|3067|3183140
pl-kurzetnik|PL85|Kurzętnik|53.4|19.58|6|3065|3094189
it-pomarance|IT16|Pomarance|43.3|10.87|6|3065|3170352
it-marina-di-fuscaldo|IT03|Marina di Fuscaldo|39.42|16.01|6|3064|2524268
it-brebbia|IT09|Brebbia|45.83|8.65|6|3063|3181591
it-sant-anna|IT20|Sant'Anna|45.17|12.27|6|3062|3219325
it-fiorano-al-serio|IT09|Fiorano al Serio|45.8|9.84|6|3057|6534965
it-chiesa|IT09|Chiesa|45.69|9.91|6|3057|8948869
pl-kaczyce|PL83|Kaczyce|49.83|18.59|6|3056|3096964
it-ornavasso|IT12|Ornavasso|45.97|8.42|6|3056|3171935
it-rodi-garganico|IT13|Rodi Garganico|41.93|15.88|6|3055|3169094
it-brancaleone-marina|IT03|Brancaleone-Marina|37.97|16.1|6|3053|2525506
it-ardenno|IT09|Ardenno|46.17|9.65|6|3051|3182896
it-bellano|IT09|Bellano|46.04|9.31|6|3050|3182227
it-lazise|IT20|Lazise|45.5|10.74|6|3049|3174975
it-casnigo|IT09|Casnigo|45.81|9.87|6|3047|3179835
it-tertenia|IT14|Tertenia|39.7|9.58|6|3045|2522944
it-solarolo-05|IT05|Solarolo|44.36|11.85|6|3045|3166446
it-cadoneghe|IT20|Cadoneghe|45.44|11.93|6|3045|3181288
pl-izabelin|PL78|Izabelin|52.3|20.82|6|3045|7535582
it-tuturano|IT13|Tuturano|40.54|17.95|6|3045|7870479
it-pove-del-grappa|IT20|Pove del Grappa|45.8|11.73|6|3044|6535013
it-tornimparte|IT01|Tornimparte|42.29|13.3|6|3042|8436239
it-lazzaro|IT03|Lazzaro|37.97|15.67|6|3041|2524421
it-pitigliano-16|IT16|Pitigliano|42.64|11.67|6|3040|3170615
it-cuveglio|IT09|Cuveglio|45.91|8.73|6|3040|6535101
it-santa-maria-apparente|IT10|Santa Maria Apparente|43.3|13.69|6|3040|8659130
it-santa-sofia|IT05|Santa Sofia|43.95|11.91|6|3037|3167363
it-borgo-hermada|IT07|Borgo Hermada|41.31|13.17|6|3037|3175666
it-bornato|IT09|Bornato|45.59|10.04|6|3035|8050893
it-resana|IT20|Resana|45.64|11.95|6|3031|3169482
pl-werbkowice|PL75|Werbkowice|50.75|23.76|6|3030|756028
it-roccasecca-stazione|IT07|Roccasecca Stazione|41.53|13.65|6|3029|3173617
it-illasi|IT20|Illasi|45.47|11.18|6|3029|3175584
it-fornovo-di-taro|IT05|Fornovo di Taro|44.69|10.1|6|3029|3176682
it-calco|IT09|Calco|45.72|9.41|6|3028|6535345
it-caleppio|IT09|Caleppio|45.43|9.38|6|3026|6693836
it-andorno-cacciorna|IT12|Andorno Cacciorna|45.61|8.06|6|3024|3183078
it-capezzano-cologna|IT04|Capezzano-Cologna|40.72|14.77|6|3023|8948870
it-ceresane-curanuova|IT12|Ceresane-Curanuova|45.52|8.01|6|3023|8948871
it-delebio|IT09|Delebio|46.14|9.46|6|3022|3177630
it-leggiuno|IT09|Leggiuno|45.88|8.62|6|3022|6534923
pl-lisia-gora|PL77|Lisia Góra|50.08|21.04|6|3019|766132
it-lettomanoppello|IT01|Lettomanoppello|42.24|14.04|6|3019|3174812
pl-bobowa|PL77|Bobowa|49.71|20.95|6|3018|775796
it-lavezzola|IT05|Lavezzola|44.56|11.88|6|3017|3174996
it-solbiate-arno|IT09|Solbiate Arno|45.72|8.81|6|3016|3166440
it-bitti|IT14|Bitti|40.48|9.38|6|3013|3181992
pl-kolbudy|PL82|Kolbudy|54.27|18.47|6|3012|3095833
it-marzanello|IT04|Marzanello|41.31|14.12|6|3012|8948872
it-san-carlo-canavese|IT12|San Carlo Canavese|45.24|7.61|6|3011|6535422
pl-wegorzyno|PL87|Węgorzyno|53.54|15.56|6|3009|3082485
it-rotondi|IT04|Rotondi|41.03|14.6|6|3009|3168894
it-briga-novarese|IT12|Briga Novarese|45.73|8.46|6|3009|3181535
it-limidi|IT05|Limidi|44.76|10.92|6|3009|8948873
it-villasmundo|IT15|Villasmundo|37.25|15.09|6|3008|2522726
it-sperlonga|IT07|Sperlonga|41.26|13.43|6|3008|3166283
it-remedello|IT09|Remedello|45.28|10.37|6|3006|6534748
it-ultimo|IT17|Ultimo|46.55|11|6|3006|6534791
it-corno-di-rosazzo|IT06|Corno di Rosazzo|45.99|13.44|6|3005|3178046
it-san-genesio-ed-uniti|IT09|San Genesio ed Uniti|45.23|9.18|6|3003|3168344
it-campora-san-giovanni|IT03|Campora San Giovanni|39.07|16.1|6|3002|2522895
pl-zaklikow|PL80|Zaklików|50.76|22.1|6|3000|754090
pl-wierzchoslawice|PL77|Wierzchosławice|50.02|20.86|6|3000|755775
pl-wawrzenczyce|PL77|Wawrzeńczyce|50.11|20.32|6|3000|756084
pl-swilcza|PL80|Świlcza|50.07|21.9|6|3000|757585
pl-mysiadlo|PL78|Mysiadło|52.1|21.02|6|3000|764226
pl-kozlowo|PL85|Kozłowo|53.31|20.29|6|3000|767763
pl-kolbiel|PL78|Kołbiel|52.06|21.48|6|3000|768807
pl-grebow|PL80|Grębów|50.57|21.87|6|3000|771477
pl-grabownica-starzenska|PL80|Grabownica Starzeńska|49.66|22.08|6|3000|771566
pl-smetowo-graniczne|PL82|Smętowo Graniczne|53.75|18.69|6|3000|3085414
pl-slonsk|PL76|Słońsk|52.56|14.81|6|3000|3085520
pl-przygodzice|PL86|Przygodzice|51.59|17.82|6|3000|3087847
pl-osielec|PL77|Osielec|49.68|19.78|6|3000|3089882
pl-kunice-zarskie|PL76|Kunice Żarskie|51.6|15.16|6|3000|3094258
pl-chroscice|PL79|Chróścice|50.78|17.81|6|3000|3101592
it-villasimius|IT14|Villasimius|39.14|9.52|6|2999|2522727
it-casamarciano|IT04|Casamarciano|40.93|14.55|6|2998|3180141
it-tronzano-vercellese|IT12|Tronzano Vercellese|45.34|8.17|6|2997|3165133
it-uri|IT14|Uri|40.64|8.49|6|2996|3165030
it-sistiana-visogliano|IT06|Sistiana-Visogliano|45.77|13.64|6|2996|3166488
it-montevago|IT15|Montevago|37.7|12.99|6|2994|2524061
it-lugagnano-val-d-arda|IT05|Lugagnano Val d'Arda|44.82|9.83|6|2994|3174503
it-solopaca|IT04|Solopaca|41.2|14.55|6|2993|3166414
pl-ryn|PL85|Ryn|53.94|21.55|6|2992|759839
pl-radomysl-wielki|PL80|Radomyśl Wielki|50.2|21.28|6|2992|760769
pl-wegliniec|PL72|Węgliniec|51.29|15.23|6|2992|3082500
pl-recz|PL87|Recz|53.26|15.55|6|2992|3087287
it-stazione-fornola|IT08|Stazione-Fornola|44.13|9.89|6|2990|8948874
it-saluggia|IT12|Saluggia|45.24|8.01|6|2989|3168615
it-rapolano-terme|IT16|Rapolano Terme|43.29|11.6|6|2989|3169592
it-daverio|IT09|Daverio|45.78|8.77|6|2989|6534919
it-grisignano-di-zocco|IT20|Grisignano di Zocco|45.49|11.71|6|2988|3175808
pl-sztutowo|PL82|Sztutowo|54.33|19.18|6|2988|7534274
pl-zubrzyca-gorna|PL77|Zubrzyca Górna|49.56|19.65|6|2987|3079986
it-appignano|IT10|Appignano|43.36|13.35|6|2987|3182963
it-monzambano|IT09|Monzambano|45.39|10.69|6|2986|3172628
it-loro-ciuffenna|IT16|Loro Ciuffenna|43.59|11.63|6|2986|3174558
it-costa-di-mezzate|IT09|Costa di Mezzate|45.66|9.8|6|2986|3177906
it-monterosso-almo|IT15|Monterosso Almo|37.09|14.76|6|2984|2524064
it-castagnole|IT20|Castagnole|45.69|12.18|6|2983|3179756
it-saint-christophe|IT19|Saint-Christophe|45.75|7.35|6|2982|6534761
pl-myszyniec|PL78|Myszyniec|53.38|21.35|6|2980|764204
pl-margonin|PL86|Margonin|52.97|17.09|6|2980|3092312
it-alessandria-della-rocca|IT15|Alessandria della Rocca|37.57|13.45|6|2979|2525749
pl-kaniow|PL83|Kaniów|49.94|19.05|6|2978|3096687
it-lagundo|IT17|Lagundo|46.68|11.13|6|2977|3175243
it-gattico|IT12|Gattico|45.71|8.52|6|2975|6535832
pl-zagorow|PL86|Zagórów|52.17|17.9|6|2974|3080929
it-thiesi|IT14|Thiesi|40.52|8.72|6|2973|3165697
it-nissoria|IT15|Nissoria|37.65|14.45|6|2969|2524004
it-dresano|IT09|Dresano|45.37|9.36|6|2968|6534939
it-aldeno|IT17|Aldeno|45.98|11.09|6|2967|3183304
it-caselle-20a|IT20|Caselle|45.49|12.01|6|2967|3219111
it-baselga-di-pine|IT17|Baselga di Pinè|46.13|11.25|6|2966|3182313
it-cologna-spiaggia|IT01|Cologna Spiaggia|42.72|13.98|6|2965|8659112
it-norcia|IT18|Norcia|42.79|13.1|6|2964|3172208
pl-zagorze|PL77|Zagórze|50.09|19.4|6|2963|3080925
it-vairano-patenora|IT04|Vairano-Patenora|41.34|14.13|6|2963|3164965
it-cavour|IT12|Cavour|44.79|7.37|6|2963|3179257
it-stella|IT10|Stella|42.89|13.81|6|2963|8948875
pl-straszyn|PL82|Straszyn|54.27|18.58|6|2962|3084527
it-bardonecchia|IT12|Bardonecchia|45.07|6.7|6|2962|3182362
pl-rogow|PL83|Rogów|49.99|18.35|6|2961|3087112
pl-polanow|PL87|Polanów|54.12|16.69|6|2960|3088492
pl-bojanowo|PL86|Bojanowo|51.71|16.75|6|2960|3103009
it-furci-siculo|IT15|Furci Siculo|37.96|15.38|6|2956|2524694
pl-kaluszyn|PL78|Kałuszyn|52.21|21.81|6|2955|769738
it-artogne|IT09|Artogne|45.85|10.17|6|2955|3182773
it-corropoli|IT01|Corropoli|42.83|13.83|6|2953|3178012
it-bagnoli-irpino|IT04|Bagnoli Irpino|40.83|15.07|6|2953|3182512
pl-osina|PL87|Osina|53.6|15.01|6|2952|3089876
it-san-piero-a-sieve|IT16|San Piero a Sieve|43.96|11.32|6|2951|3167869
it-fornovo-san-giovanni|IT09|Fornovo San Giovanni|45.5|9.68|6|2951|3176680
pl-odrzykon|PL80|Odrzykoń|49.74|21.74|6|2950|763401
it-ostra|IT10|Ostra|43.62|13.16|6|2947|3171788
it-pianella|IT01|Pianella|42.4|14.05|6|2946|3170988
it-caldonazzo|IT17|Caldonazzo|45.99|11.26|6|2946|3181207
it-san-polo-di-piave|IT20|San Polo di Piave|45.79|12.39|6|2945|3218410
pl-wielbark|PL85|Wielbark|53.4|20.95|6|2943|755907
it-chignolo-d-isola|IT09|Chignolo d'Isola|45.67|9.53|6|2943|6534960
it-orani|IT14|Orani|40.25|9.18|6|2942|3171992
it-verbicaro|IT03|Verbicaro|39.76|15.91|6|2940|2522785
it-marone|IT09|Marone|45.74|10.1|6|2940|3173880
pl-lwowek|PL86|Lwówek|52.45|16.18|6|2939|3092639
it-aquileia|IT06|Akwileja;Aquileia;Aquileia|45.77|13.37|6|2939|3182943
it-san-giorgio-morgeto|IT03|San Giorgio Morgeto|38.39|16.09|6|2938|2523472
pl-drobin|PL78|Drobin|52.74|19.99|6|2938|3100124
it-anguillara-veneta|IT20|Anguillara Veneta|45.14|11.88|6|2938|3183060
it-mansue|IT20|Mansuè|45.82|12.54|6|2937|3174055
it-ciro|IT03|Cirò|39.38|17.06|6|2936|2524980
pl-zielonki|PL77|Zielonki|50.12|19.92|6|2936|3080156
it-stallavena-lugo|IT20|Stallavena-Lugo|45.56|11|6|2936|3174491
pl-jasien-77|PL77|Jasień|49.97|20.57|6|2934|770357
pl-daleszyce|PL84|Daleszyce|50.8|20.81|6|2932|773453
it-giarratana|IT15|Giarratana|37.05|14.79|6|2932|2524619
pl-uniejow|PL74|Uniejów|51.97|18.79|6|2932|3082801
it-villanterio|IT09|Villanterio|45.22|9.36|6|2932|3164174
it-perosa-argentina|IT12|Perosa Argentina|44.96|7.19|6|2932|3171193
it-malcesine|IT20|Malcesine|45.76|10.81|6|2929|3174188
it-san-pietro-in-gu|IT20|San Pietro in Gu|45.61|11.67|6|2927|3167821
it-pozzonovo|IT20|Pozzonovo|45.2|11.79|6|2927|3169988
it-polverigi|IT10|Polverigi|43.53|13.38|6|2927|3170357
pl-bobrowniki|PL83|Bobrowniki|50.38|18.99|6|2926|3103154
it-albinia|IT16|Albinia|42.5|11.21|6|2926|6543983
pl-kamionka-wielka|PL77|Kamionka Wielka|49.57|20.82|6|2925|769609
pl-zloty-stok|PL72|Złoty Stok|50.44|16.88|6|2925|3080061
pl-albigowa|PL80|Albigowa|50.01|22.22|6|2923|776759
pl-grojec-77|PL77|Grojec|49.98|19.24|6|2923|3098277
it-pratole|IT04|Pratole|40.63|14.93|6|2923|8948876
it-licodia-eubea|IT15|Licodia Eubea|37.16|14.71|6|2921|2524392
it-romanengo|IT09|Romanengo|45.38|9.79|6|2921|3169059
pl-pilchowice|PL83|Pilchowice|50.22|18.56|6|2919|3089019
it-borgofranco-d-ivrea|IT12|Borgofranco d'Ivrea|45.52|7.86|6|2918|3181799
it-porto-ceresio|IT09|Porto Ceresio|45.91|8.9|6|2917|3170103
it-canepina|IT07|Canepina|42.38|12.23|6|2916|3180849
it-trappeto|IT15|Trappeto|38.07|13.04|6|2916|6535662
it-cura-carpignano|IT09|Cura Carpignano|45.21|9.26|6|2916|6535794
it-antegnate|IT09|Antegnate|45.49|9.79|6|2915|3183041
pl-ryjewo|PL82|Ryjewo|53.84|18.96|6|2914|3086524
pl-kaczory|PL86|Kaczory|53.1|16.88|6|2911|3096966
it-agna|IT20|Agna|45.17|11.96|6|2909|3183434
it-briosco|IT09|Briosco|45.71|9.24|6|2906|6534935
pl-dziwnow|PL87|Dziwnów|54.03|14.77|6|2904|3099783
it-coppito|IT01|Coppito|42.37|13.34|6|2903|3178135
it-castelverde|IT09|Castelverde|45.19|10|6|2903|3179452
it-sossano|IT20|Sossano|45.36|11.51|6|2902|3166341
pl-konopiska|PL83|Konopiska|50.73|19.01|6|2901|3095311
pl-czudec|PL80|Czudec|49.94|21.84|6|2900|773695
pl-zembrzyce|PL77|Zembrzyce|49.78|19.6|6|2900|3080291
pl-stroza|PL77|Stróża|49.8|19.92|6|2900|3084507
pl-lagiewniki|PL72|Łagiewniki|50.79|16.84|6|2900|3094003
pl-bystra-77|PL77|Bystra|49.65|19.78|6|2900|3101992
it-santo-stefano-belbo|IT12|Santo Stefano Belbo|44.71|8.23|6|2899|3167249
it-castri-di-lecce|IT13|Castri di Lecce|40.27|18.26|6|2899|3179383
it-san-fior-di-sopra|IT20|San Fior di Sopra|45.92|12.36|6|2898|3168381
it-san-pietro|IT04|San Pietro|40.82|14.78|6|2898|8948877
pl-lesnica|PL79|Leśnica|50.43|18.19|6|2897|3093577
it-atella|IT02|Atella|40.88|15.65|6|2896|3182704
it-castrofilippo|IT15|Castrofilippo|37.35|13.75|6|2895|2525076
pl-trawniki|PL75|Trawniki|51.14|23|6|2893|756819
it-mantignano-ugnano|IT16|Mantignano-Ugnano|43.78|11.17|6|2893|8469157
it-viguzzolo|IT12|Viguzzolo|44.91|8.92|6|2892|3164314
it-sori|IT08|Sori|44.37|9.1|6|2888|3166359
it-cannara|IT18|Cannara|43|12.58|6|2888|3180826
it-palau|IT14|Palau|41.18|9.38|6|2885|3171654
it-cavallasca|IT09|Cavallasca|45.81|9.03|6|2883|6534927
it-san-rocco-al-porto|IT09|San Rocco al Porto|45.08|9.7|6|2883|6535719
it-burcei|IT14|Burcei|39.34|9.36|6|2882|2525487
it-pozza|IT05|Pozza|44.53|10.89|6|2882|3170014
it-cavallino-20|IT20|Cavallino|45.47|12.55|6|2881|8714217
it-le-rughe|IT07|Le Rughe|42.07|12.38|6|2879|8948879
it-sirignano|IT04|Sirignano|40.95|14.63|6|2878|3166501
it-veniano|IT09|Veniano|45.72|8.99|6|2876|6534454
pl-lacko|PL77|Łącko|49.56|20.44|6|2875|766877
it-caselette|IT12|Caselette|45.11|7.49|6|2875|3179922
it-san-prospero|IT05|San Prospero|44.79|11.02|6|2874|6535029
it-cugliate-fabiasco|IT09|Cugliate-Fabiasco|45.95|8.82|6|2873|6534917
it-carlazzo|IT09|Carlazzo|46.04|9.16|6|2872|3180500
it-acerno|IT04|Acerno|40.74|15.06|6|2872|3183544
it-novedrate|IT09|Novedrate|45.7|9.12|6|2872|6534443
it-sacrofano|IT07|Sacrofano|42.1|12.45|6|2871|3168725
it-saltrio|IT09|Saltrio|45.87|8.92|6|2870|6534403
it-riale|IT05|Riale|44.48|11.23|6|2869|3169446
it-maleo|IT09|Maleo|45.17|9.76|6|2868|3174183
it-balangero|IT12|Balangero|45.27|7.52|6|2868|3182466
it-sant-agostino|IT05|Sant'Agostino|44.79|11.39|6|2867|3167629
it-gressan|IT19|Gressan|45.72|7.29|6|2867|3175840
it-scandale|IT03|Scandale|39.12|16.96|6|2866|2523202
it-pascarola|IT04|Pascarola|40.98|14.31|6|2866|8948880
it-sezze-scalo|IT07|Sezze Scalo|41.5|13.04|6|2865|8468672
pl-lubasz|PL86|Lubasz|52.85|16.52|6|2861|3093029
pl-gaszowice|PL83|Gaszowice|50.11|18.43|6|2861|3099452
it-corchiano|IT07|Corchiano|42.34|12.36|6|2861|3178119
it-erbusco|IT09|Erbusco|45.6|9.97|6|2860|6534541
it-ferriera|IT12|Ferriera|45.08|7.43|6|2860|8948881
it-petacciato|IT11|Petacciato|42.01|14.86|6|2858|3171114
it-lascari|IT15|Lascari|38|13.94|6|2857|2524438
it-fornaci|IT20|Fornaci|45.65|12.44|6|2856|3176713
it-lenola|IT07|Lenola|41.4|13.46|6|2855|3174891
it-castel-san-niccolo|IT16|Castel San Niccolò|43.74|11.71|6|2855|3179483
it-roncoferraro|IT09|Roncoferraro|45.14|10.94|6|2854|3168999
it-azzano-mella|IT09|Azzano Mella|45.45|10.12|6|2854|6535787
it-termeno|IT17|Termeno|46.34|11.24|6|2853|3165783
it-ronco-scrivia|IT08|Ronco Scrivia|44.61|8.95|6|2853|3168990
it-jerzu|IT14|Jerzu|39.79|9.52|6|2851|2524534
pl-legowo|PL82|Łęgowo|54.23|18.64|6|2850|3093681
pl-kamiensk|PL74|Kamieńsk|51.2|19.5|6|2850|3096763
pl-poniec|PL86|Poniec|51.76|16.81|6|2849|3088345
pl-dopiewo|PL86|Dopiewo|52.36|16.68|6|2848|3100171
it-foresto-sparso|IT09|Foresto Sparso|45.69|9.92|6|2847|6534507
pl-ceglow|PL78|Cegłów|52.15|21.74|6|2846|774649
it-bulciago|IT09|Bulciago|45.75|9.29|6|2846|6535344
pl-pieniezno|PL85|Pieniężno|54.24|20.13|6|2845|762311
pl-osieciny|PL73|Osięciny|52.63|18.72|6|2845|3089941
it-san-giovanni-bianco|IT09|San Giovanni Bianco|45.87|9.65|6|2844|3168255
it-milena|IT15|Milena|37.47|13.74|6|2840|2524152
pl-jankowice|PL83|Jankowice|50|18.99|6|2840|3097660
it-codogne|IT20|Codognè|45.86|12.41|6|2840|3178500
it-brescello|IT05|Brescello|44.9|10.51|6|2839|3181555
it-caltana|IT20|Caltana|45.48|12.03|6|2838|3181169
pl-sonina|PL80|Sonina|50.06|22.27|6|2836|758575
it-san-damaso|IT05|San Damaso|44.6|10.97|6|2834|8948882
it-antella|IT16|Antella|43.73|11.32|6|2831|3183039
it-camporotondo-etneo|IT15|Camporotondo Etneo|37.57|15|6|2831|6535326
it-sant-oreste|IT07|Sant'Oreste|42.23|12.52|6|2830|3167269
it-saint-pierre|IT19|Saint-Pierre|45.71|7.23|6|2830|3168714
it-lauro|IT04|Lauro|40.88|14.63|6|2830|3175030
pl-sulmierzyce|PL86|Sulmierzyce|51.61|17.53|6|2829|3084184
it-samolaco|IT09|Samolaco|46.24|9.39|6|2829|6534731
it-laghetto|IT07|Laghetto|41.86|12.72|6|2829|8948883
it-due-carrare|IT20|Due Carrare|45.29|11.82|6|2829|9036399
it-nulvi|IT14|Nulvi|40.78|8.74|6|2827|3172158
it-chef-lieu|IT19|Chef-Lieu|45.75|7.35|6|2827|8948884
pl-przechlewo|PL82|Przechlewo|53.8|17.25|6|2826|3088017
it-trescore-cremasco|IT09|Trescore Cremasco|45.4|9.62|6|2826|3165225
pl-nowe-miasteczko|PL76|Nowe Miasteczko|51.69|15.73|6|2825|3090616
it-codaruina|IT14|Codaruina|40.93|8.82|6|2825|3178513
it-castel-rozzone|IT09|Castel Rozzone|45.55|9.62|6|2824|6535776
it-maranola-trivio|IT07|Maranola-Trivio|41.29|13.63|6|2823|3174018
it-bellagio|IT09|Bellagio|45.99|9.26|6|2823|3182230
it-san-francesco|IT16|San Francesco|43.77|11.45|6|2823|8948885
it-tiggiano|IT13|Tiggiano|39.9|18.37|6|2822|2522934
pl-jawornik|PL77|Jawornik|49.86|19.89|6|2822|3097355
it-minori|IT04|Minori|40.65|14.63|6|2822|3173392
it-carbonate|IT09|Carbonate|45.69|8.94|6|2822|6534415
it-roncofreddo|IT05|Roncofreddo|44.04|12.3|6|2819|3168998
it-cassacco|IT06|Cassacco|46.17|13.19|6|2819|3179800
it-torgiano|IT18|Torgiano|43.03|12.44|6|2816|3165527
it-torchione-moia|IT09|Torchione-Moia|46.15|9.86|6|2816|8948886
it-san-raffaele-cimena|IT12|San Raffaele Cimena|45.15|7.85|6|2815|6534320
pl-wilamowice|PL83|Wilamowice|49.92|19.15|6|2813|3082025
it-vernole|IT13|Vernole|40.29|18.3|6|2813|3164532
it-santa-rufina|IT07|Santa Rufina|42.41|12.92|6|2813|3167366
it-fluminimaggiore|IT14|Fluminimaggiore|39.44|8.5|6|2812|2524731
it-pozzo-d-adda|IT09|Pozzo d'Adda|45.57|9.5|6|2810|6534487
it-valentano|IT07|Valentano|42.56|11.83|6|2809|3164923
it-mogliano|IT10|Mogliano|43.19|13.49|6|2809|3173315
it-castronuovo-di-sicilia|IT15|Castronuovo di Sicilia|37.68|13.6|6|2808|2525074
pl-pelczyce|PL87|Pełczyce|53.04|15.3|6|2808|3089286
it-sesto-ed-uniti|IT09|Sesto ed Uniti|45.18|9.91|6|2808|3166602
it-san-michele-all-adige|IT17|San Michele All'Adige|46.19|11.13|6|2808|3167963
it-ostiano|IT09|Ostiano|45.22|10.25|6|2808|3171794
pl-chorzele|PL78|Chorzele|53.26|20.9|6|2807|774387
it-migliarino-16|IT16|Migliarino|43.77|10.34|6|2807|3173448
it-pabillonis|IT14|Pabillonis|39.59|8.72|6|2806|2523943
pl-kamesznica|PL83|Kamesznica|49.56|19.02|6|2806|3096847
it-misano-di-gera-d-adda|IT09|Misano di Gera d'Adda|45.47|9.62|6|2806|3173362
it-mezzano|IT05|Mezzano|44.47|12.09|6|2805|3173501
pl-kurow|PL75|Kurów|51.39|22.19|6|2804|766980
pl-ryglice|PL77|Ryglice|49.88|21.14|6|2802|759859
pl-klomnice|PL83|Kłomnice|50.92|19.36|6|2802|3096048
it-grotte-santo-stefano|IT07|Grotte Santo Stefano|42.52|12.17|6|2802|3175764
it-grezzago|IT09|Grezzago|45.59|9.5|6|2802|6535148
it-quiliano|IT08|Quiliano|44.29|8.41|6|2801|3169670
pl-pysznica|PL80|Pysznica|50.57|22.13|6|2800|760871
pl-medyka|PL80|Medyka|49.81|22.92|6|2800|765028
pl-kasina-wielka|PL77|Kasina Wielka|49.73|20.14|6|2800|769443
pl-brzeznica|PL80|Brzeźnica|50.1|21.48|6|2800|775136
pl-tworkow|PL83|Tworków|50.01|18.24|6|2800|3082933
pl-radziszow|PL77|Radziszów|49.94|19.82|6|2800|3087415
pl-lambinowice|PL79|Łambinowice|50.54|17.56|6|2800|3093941
pl-komprachcice|PL79|Komprachcice|50.64|17.83|6|2800|3095367
pl-glogoczow|PL77|Głogoczów|49.89|19.87|6|2800|3099214
it-quattro-castella|IT05|Quattro Castella|44.63|10.47|6|2800|3169687
pl-ilowo-osada|PL85|Iłowo -Osada|53.17|20.29|6|2800|7534560
pl-letownia|PL77|Łętownia|49.7|19.87|6|2800|7535672
pl-frydrychowice|PL77|Frydrychowice|49.9|19.42|6|2799|3099629
it-vercurago|IT09|Vercurago|45.81|9.42|6|2799|3164562
it-offida|IT10|Offida|42.93|13.7|6|2798|3172104
it-vighizzolo|IT09|Vighizzolo|45.44|10.36|6|2798|8948887
it-rogeno|IT09|Rogeno|45.78|9.27|6|2796|6535358
pl-smolec|PL72|Smolec|51.07|16.88|6|2795|3085357
it-pralboino|IT09|Pralboino|45.27|10.22|6|2795|3169954
it-courmayeur|IT19|Courmayeur|45.8|6.97|6|2794|3177872
pl-radlow|PL77|Radłów|50.08|20.85|6|2793|760783
pl-boronow|PL83|Boronów|50.67|18.91|6|2793|3102869
it-romano-canavese|IT12|Romano Canavese|45.4|7.87|6|2792|3169057
pl-wasosz|PL72|Wąsosz|51.56|16.69|6|2789|3082556
it-gussola|IT09|Gussola|45.01|10.35|6|2789|3175669
it-villamar|IT14|Villamar|39.62|8.96|6|2788|2522749
it-uras|IT14|Uras|39.7|8.7|6|2787|2522826
it-isili|IT14|Isili|39.74|9.11|6|2785|2524498
it-coazze|IT12|Coazze|45.05|7.3|6|2785|3178536
it-bosconero|IT12|Bosconero|45.27|7.77|6|2784|3181684
it-anghiari|IT16|Anghiari|43.54|12.06|6|2784|3183066
it-salorno|IT17|Salorno|46.24|11.21|6|2783|3168632
it-piano-di-follo|IT08|Piano di Follo|44.16|9.86|6|2783|3170946
it-campo-ligure|IT08|Campo Ligure|44.54|8.7|6|2783|3180957
it-albaredo-d-adige|IT20|Albaredo d'Adige|45.32|11.28|6|2783|3183350
it-galzignano|IT20|Galzignano|45.31|11.73|6|2782|3176346
it-campagna|IT04|Campagna|40.67|15.11|6|2782|3181066
it-montepaone-lido|IT03|Montepaone Lido|38.73|16.54|6|2780|8354627
pl-wyszogrod|PL78|Wyszogród|52.39|20.19|6|2779|754451
it-paterno-02|IT02|Paterno|40.38|15.74|6|2778|3171392
it-brognoligo-costalunga|IT20|Brognoligo-Costalunga|45.45|11.29|6|2777|8948888
it-puegnago-sul-garda|IT09|Puegnago sul Garda|45.57|10.51|6|2776|6534747
it-fossalta-di-portogruaro|IT20|Fossalta di Portogruaro|45.79|12.91|6|2775|3176645
it-mormanno|IT03|Mormanno|39.89|15.99|6|2771|2524049
pl-izbica-kujawska|PL73|Izbica Kujawska|52.42|18.76|6|2771|3097841
it-somaglia|IT09|Somaglia|45.15|9.63|6|2771|6535721
it-montaione|IT16|Montaione|43.55|10.91|6|2770|3173103
it-bolognetta|IT15|Bolognetta|37.97|13.46|6|2769|2525537
pl-rudy|PL83|Rudy|50.19|18.45|6|2768|3086732
it-coperchia|IT04|Coperchia|40.72|14.77|6|2768|8948889
it-maida|IT03|Maida|38.86|16.36|6|2766|2524331
pl-miedzylesie|PL72|Międzylesie|50.15|16.67|6|2766|3091979
it-castagnaro|IT20|Castagnaro|45.12|11.41|6|2764|3179768
pl-walim|PL72|Walim|50.7|16.44|6|2763|3082678
pl-bardo|PL72|Bardo|50.51|16.74|6|2763|3103847
it-migliarino|IT05|Migliarino|44.77|11.93|6|2763|3173447
it-capolona|IT16|Capolona|43.57|11.86|6|2763|6535027
it-airuno|IT09|Airuno|45.75|9.43|6|2762|3183376
it-torchiati|IT04|Torchiati|40.82|14.8|6|2762|8199399
it-castiglione-dei-pepoli|IT05|Castiglione dei Pepoli|44.14|11.16|6|2761|3179421
it-bolotana|IT14|Bolotana|40.32|8.96|6|2761|3181918
it-ome|IT09|Ome|45.63|10.12|6|2761|6534552
it-casali-san-potito|IT04|Casali-San Potito|40.76|14.68|6|2761|8948890
it-ospedaletti|IT08|Ospedaletti|43.8|7.72|6|2760|3171839
it-predappio|IT05|Predappio|44.1|11.98|6|2760|6535603
pl-knyszyn|PL81|Knyszyn|53.31|22.92|6|2758|768963
it-paglieta|IT01|Paglieta|42.16|14.5|6|2758|3171678
it-linera|IT15|Linera|37.66|15.14|6|2757|2524384
it-marciano-della-chiana|IT16|Marciano della Chiana|43.3|11.79|6|2757|3173993
it-limido-comasco|IT09|Limido Comasco|45.69|8.98|6|2756|6535127
it-campofranco|IT15|Campofranco|37.51|13.71|6|2755|2525421
it-berchidda|IT14|Berchidda|40.78|9.17|6|2754|3182170
pl-rogoznik|PL83|Rogoźnik|50.39|19.04|6|2753|3087076
pl-czernikowo|PL73|Czernikowo|52.95|18.94|6|2752|3100994
it-bolognano-vignole|IT17|Bolognano-Vignole|45.91|10.9|6|2752|8948891
pl-nowy-wisnicz|PL77|Nowy Wiśnicz|49.91|20.46|6|2751|763521
it-montalto-uffugo|IT03|Montalto Uffugo|39.4|16.16|6|2751|2524076
pl-wola-filipowska|PL77|Wola Filipowska|50.13|19.58|6|2751|3081583
pl-debe-wielkie|PL78|Dębe Wielkie|52.2|21.44|6|2750|773386
it-poggio-imperiale|IT13|Poggio Imperiale|41.83|15.37|6|2750|3170463
it-turriaco|IT06|Turriaco|45.82|13.44|6|2749|3165090
it-grottazzolina|IT10|Grottazzolina|43.12|13.61|6|2748|3175770
pl-wachock|PL84|Wąchock|51.07|21.01|6|2747|756258
pl-kwilcz|PL86|Kwilcz|52.56|16.09|6|2746|3094072
it-abbasanta|IT14|Abbasanta|40.13|8.82|6|2746|3183579
it-botrugno|IT13|Botrugno|40.06|18.32|6|2744|3181670
it-taggi|IT20|Taggì|45.46|11.82|6|2744|8948892
it-san-nicolo-09|IT09|San Nicolò|46.46|10.41|6|2742|3164912
it-osilo|IT14|Osilo|40.74|8.67|6|2741|3171849
it-cavaglia|IT12|Cavaglià|45.41|8.09|6|2741|3179336
it-torrazza-piemonte|IT12|Torrazza Piemonte|45.22|7.98|6|2741|6535819
it-mornico-al-serio|IT09|Mornico al Serio|45.59|9.81|6|2739|6535177
it-petralia-sottana|IT15|Petralia Sottana|37.81|14.09|6|2738|2523821
it-gazoldo-degli-ippoliti|IT09|Gazoldo degli Ippoliti|45.2|10.58|6|2738|3176257
pl-ksiaz-wielkopolski|PL86|Książ Wielkopolski|52.06|17.24|6|2736|3094355
it-gavoi|IT14|Gavoi|40.16|9.19|6|2733|3176260
it-sant-arsenio|IT04|Sant'Arsenio|40.47|15.48|6|2731|3167367
it-brienza|IT02|Brienza|40.48|15.63|6|2731|6535311
it-san-vito-lo-capo|IT15|San Vito Lo Capo|38.17|12.74|6|2730|2523238
it-annone-veneto|IT20|Annone Veneto|45.79|12.69|6|2730|3183049
pl-wysoka|PL86|Wysoka|53.18|17.08|6|2728|3081128
it-limbadi-caroni|IT03|Limbadi-Caroni|38.56|15.96|6|2727|2524388
it-prata-camportaccio|IT09|Prata Camportaccio|46.31|9.4|6|2727|3169939
it-raiano|IT01|Raiano|42.1|13.81|6|2726|3169626
it-fiesole|IT16|Fiesole|43.8|11.29|6|2725|3177019
pl-belzec|PL75|Bełżec|50.38|23.44|6|2723|7576105
it-strettoia|IT16|Strettoia|43.99|10.19|6|2722|3166099
it-arsiero|IT20|Arsiero|45.8|11.36|6|2720|3182789
pl-stoczek-lukowski|PL75|Stoczek Łukowski|51.96|21.97|6|2718|758157
pl-wreczyca-wielka|PL83|Wręczyca Wielka|50.85|18.92|6|2718|3081387
pl-psary|PL83|Psary|50.38|19.12|6|2717|3087743
it-bressana|IT09|Bressana|45.08|9.13|6|2716|3181551
it-maratea|IT02|Maratea|40|15.72|6|2715|2524287
it-peccioli|IT16|Peccioli|43.55|10.72|6|2715|3171352
pl-golczewo|PL87|Golczewo|53.82|14.98|6|2714|3098991
it-pozzomaggiore|IT14|Pozzomaggiore|40.4|8.66|6|2712|3169990
it-grignano-polesine|IT20|Grignano Polesine|45.04|11.75|6|2711|8948893
it-piscina|IT12|Piscina|44.92|7.43|6|2710|6535414
pl-pogorska-wola|PL77|Pogórska Wola|50.02|21.16|6|2707|761714
it-papanice|IT03|Papanice|39.07|17.03|6|2705|2523885
it-grandate|IT09|Grandate|45.77|9.05|6|2705|3175936
it-bevagna|IT18|Bevagna|42.94|12.61|6|2705|3182096
it-bagnolo-piemonte|IT12|Bagnolo Piemonte|44.76|7.31|6|2704|3182499
it-trecella|IT09|Trecella|45.51|9.48|6|2704|8948894
it-praticello|IT05|Praticello|44.8|10.47|6|2704|8948895
it-licinella-torre-di-paestum|IT04|Licinella-Torre di Paestum|40.41|15|6|2704|9036400
it-miradolo-terme|IT09|Miradolo Terme|45.17|9.44|6|2702|3173377
it-felegara|IT05|Felegara|44.72|10.11|6|2702|3177129
it-brisighella|IT05|Brisighella|44.22|11.77|6|2702|3181521
pl-tymbark|PL77|Tymbark|49.73|20.33|6|2700|756474
pl-skarzysko-koscielne|PL84|Skarżysko Kościelne|51.14|20.91|6|2700|759140
pl-nawojowa|PL77|Nawojowa|49.57|20.74|6|2700|764067
pl-krynki|PL81|Krynki|53.26|23.77|6|2700|767357
pl-kamien|PL80|Kamień|50.34|22.14|6|2700|769719
pl-horyniec-zdroj|PL80|Horyniec-Zdrój|50.19|23.36|6|2700|770986
pl-bukowina-tatrzanska|PL77|Bukowina Tatrzańska|49.34|20.11|6|2700|774790
pl-tolkmicko|PL85|Tolkmicko|54.32|19.53|6|2700|3083334
it-rasun-anterselva|IT17|Rasun Anterselva|46.78|12.05|6|2700|6534785
pl-lubicz-dolny|PL73|Lubicz Dolny|53.03|18.75|6|2700|7535492
pl-michalowice|PL78|Michałowice|52.17|20.88|6|2699|764947
pl-iwkowa|PL77|Iwkowa|49.82|20.59|6|2699|770762
it-letojanni|IT15|Letojanni|37.88|15.31|6|2699|2524400
pl-rzeszotary|PL77|Rzeszotary|49.95|19.97|6|2698|3086415
it-burgio|IT15|Burgio|37.6|13.29|6|2697|2525485
pl-rydzyna|PL86|Rydzyna|51.79|16.67|6|2696|3086527
it-bricherasio|IT12|Bricherasio|44.82|7.3|6|2694|3181539
it-torvaianica-alta|IT07|Torvaianica Alta|41.63|12.5|6|2694|9036401
it-cividate-camuno|IT09|Cividate Camuno|45.94|10.27|6|2692|3178602
pl-milakowo|PL85|Miłakowo|54.01|20.07|6|2691|764752
pl-proszkow|PL79|Prószków|50.58|17.87|6|2691|3088077
it-verderio-inferiore|IT09|Verderio Inferiore|45.67|9.43|6|2691|6535363
it-san-cono|IT15|San Cono|37.29|14.37|6|2690|2523509
it-gruaro|IT20|Gruaro|45.83|12.84|6|2690|3175756
it-francavilla-in-sinni|IT02|Francavilla in Sinni|40.08|16.2|6|2690|3176602
it-san-giuseppe|IT05|San Giuseppe|44.72|12.22|6|2689|3168216
it-padula|IT04|Padula|40.34|15.66|6|2688|3171718
it-buonconvento|IT16|Buonconvento|43.13|11.48|6|2688|3181407
it-guasila|IT14|Guasila|39.56|9.04|6|2687|2524551
it-civitella-roveto|IT01|Civitella Roveto|41.91|13.42|6|2687|3178566
it-cenate-di-sotto|IT09|Cenate di Sotto|45.7|9.83|6|2687|6534495
it-roccadaspide|IT04|Roccadaspide|40.42|15.19|6|2686|3169191
it-buccino|IT04|Buccino|40.64|15.38|6|2686|3181458
it-montalbano|IT13|Montalbano|40.78|17.48|6|2686|7289464
it-pavone-del-mella|IT09|Pavone del Mella|45.3|10.21|6|2684|3171356
it-comeana|IT16|Comeana|43.79|11.06|6|2683|3178239
it-dervio|IT09|Dervio|46.08|9.31|6|2681|3177616
it-costigliole-saluzzo|IT12|Costigliole Saluzzo|44.56|7.49|6|2681|3177880
it-nago-torbole|IT17|Nago-Torbole|45.88|10.89|6|2679|3172402
it-terzo-d-aquileia|IT06|Terzo d'Aquileia|45.8|13.34|6|2679|3217462
it-lamie-di-olimpie-selva|IT13|Lamie di Olimpie-Selva|40.82|17.33|6|2679|8948897
pl-chwaszczyno|PL82|Chwaszczyno|54.44|18.42|6|2678|3101471
it-luisago|IT09|Luisago|45.76|9.04|6|2677|6535130
it-scena|IT17|Scena|46.69|11.19|6|2677|6535868
pl-milejow|PL75|Milejów|51.23|22.92|6|2676|764740
pl-mierzecice|PL83|Mierzęcice|50.45|19.13|6|2676|3091894
it-porto-ercole|IT16|Porto Ercole|42.4|11.21|6|2676|3170119
it-battifolle-ruscello-poggiola|IT16|Battifolle-Ruscello-Poggiola|43.45|11.8|6|2676|3170462
it-castelforte|IT07|Castelforte|41.29|13.83|6|2676|3179692
it-cavaso-del-tomba|IT20|Cavaso del Tomba|45.86|11.9|6|2675|6534799
it-marina-di-camerota|IT04|Marina di Camerota|40|15.37|6|2674|2524270
pl-piekoszow|PL84|Piekoszów|50.88|20.46|6|2671|762331
pl-majdan-krolewski|PL80|Majdan Królewski|50.38|21.75|6|2671|765514
pl-czyzew|PL81|Czyżew|52.8|22.31|6|2670|773676
pl-bialowieza|PL81|Białowieża|52.7|23.87|6|2670|776092
it-moiano|IT04|Moiano|40.65|14.47|6|2670|8948898
it-caiazzo|IT04|Caiazzo|41.18|14.36|6|2669|3181267
it-limatola|IT04|Limatola|41.14|14.39|6|2668|3174721
it-sarmato|IT05|Sarmato|45.06|9.5|6|2667|3167124
it-cantalupo|IT09|Cantalupo|45.58|8.98|6|2667|8948899
it-san-pietro-20|IT20|San Pietro|45.44|11.13|6|2667|8948900
it-siano-03|IT03|Siano|38.92|16.6|6|2666|2523125
it-barile|IT02|Barile|40.94|15.67|6|2665|3182343
it-barco|IT05|Barco|44.69|10.5|6|2665|3182371
pl-krzemienica|PL80|Krzemienica|50.06|22.18|6|2664|767300
it-san-maurizio-d-opaglio|IT12|San Maurizio D'Opaglio|45.77|8.4|6|2663|3167989
it-la-salute-di-livenza|IT20|La Salute di Livenza|45.65|12.8|6|2663|3168613
it-san-martino-in-campo|IT18|San Martino in Campo|43.04|12.4|6|2662|3168015
it-casella|IT08|Casella|44.54|9|6|2662|3179920
it-gemonio|IT09|Gemonio|45.88|8.67|6|2661|3176233
it-albuccione|IT07|Albuccione|41.95|12.7|6|2661|8948901
it-savignano-sul-panaro|IT05|Savignano sul Panaro|44.48|11.04|6|2658|3167031
it-burano|IT20|Burano|45.49|12.42|6|2658|3181402
it-beinette|IT12|Beinette|44.36|7.64|6|2658|3182244
pl-chelmiec|PL77|Chełmiec|49.63|20.66|6|2657|774554
it-persico-dosimo|IT09|Persico Dosimo|45.19|10.11|6|2657|6534560
it-sinigo|IT17|Sinigo|46.63|11.18|6|2657|8948902
it-pioppo|IT15|Pioppo|38.05|13.23|6|2656|2523774
it-chiusa-sclafani|IT15|Chiusa Sclafani|37.68|13.27|6|2656|2525003
it-notaresco|IT01|Notaresco|42.66|13.89|6|2656|3172199
pl-janow-podlaski|PL75|Janów Podlaski|52.19|23.21|6|2655|770413
pl-cybinka|PL76|Cybinka|52.19|14.8|6|2655|3101255
it-campo-tizzoro|IT16|Campo Tizzoro|44.04|10.85|6|2655|3180910
pl-annopol|PL75|Annopol|50.89|21.86|6|2654|776677
it-ordona|IT13|Ordona|41.32|15.63|6|2654|3171973
it-biancade|IT20|Biancade|45.65|12.36|6|2654|3219085
it-oppeano|IT20|Oppeano|45.3|11.18|6|2653|3171995
it-stanghella|IT20|Stanghella|45.14|11.76|6|2651|3166194
it-pellestrina|IT20|Pellestrina|45.28|12.3|6|2651|3171286
it-parre|IT09|Parre|45.87|9.89|6|2651|3171445
it-cunardo|IT09|Cunardo|45.93|8.81|6|2651|6534918
it-san-martino-valle-caudina|IT04|San Martino Valle Caudina|41.03|14.66|6|2650|3167998
it-passons|IT06|Passons|46.07|13.19|6|2649|3220012
pl-klecko|PL86|Kłecko|52.63|17.43|6|2648|3096165
pl-slawatycze|PL75|Sławatycze|51.76|23.55|6|2647|758973
it-gerbole-zucche|IT12|Gerbole-Zucche|44.99|7.52|6|2645|9036402
pl-niechobrz|PL80|Niechobrz|49.99|21.88|6|2644|764026
it-filadelfia|IT03|Filadelfia|38.78|16.29|6|2644|2524758
it-molochio|IT03|Molochio|38.31|16.03|6|2643|2524100
it-sondalo|IT09|Sondalo|46.33|10.33|6|2642|3166398
pl-rudnik|PL77|Rudnik|49.85|19.85|6|2641|3086760
it-san-martino-di-venezze|IT20|San Martino di Venezze|45.13|11.87|6|2641|3168017
pl-czeremcha|PL81|Czeremcha|52.52|23.35|6|2640|773802
pl-swieciechowa|PL86|Święciechowa|51.86|16.5|6|2640|3084071
it-prato-allo-stelvio|IT17|Prato Allo Stelvio|46.62|10.59|6|2640|3169914
it-mussotto|IT12|Mussotto|44.72|8.03|6|2640|8948903
it-robegano|IT20|Robegano|45.54|12.12|6|2640|8948904
it-marano-principato|IT03|Marano Principato|39.3|16.17|6|2639|2524289
it-gambellara|IT20|Gambellara|45.46|11.34|6|2639|6535581
pl-goscino|PL87|Gościno|54.05|15.65|6|2636|3098665
it-albignano|IT09|Albignano|45.5|9.49|6|2635|3183320
pl-piaski-75|PL75|Piaski|51.14|22.85|6|2634|762390
it-san-gillio|IT12|San Gillio|45.14|7.53|6|2631|3168321
it-sommariva-perno|IT12|Sommariva Perno|44.75|7.9|6|2626|3166406
it-argelato|IT05|Argelato|44.64|11.34|6|2626|3182879
it-mezzojuso|IT15|Mezzojuso|37.87|13.47|6|2624|2524163
it-sciara|IT15|Sciara|37.92|13.76|6|2623|2523193
it-san-bartolomeo-al-mare|IT08|San Bartolomeo al Mare|43.92|8.1|6|2622|6355084
pl-dlugoleka|PL72|Długołęka|51.18|17.19|6|2620|3100421
it-caulonia-marina|IT03|Caulonia Marina|38.35|16.46|6|2620|8051464
pl-rozan|PL78|Różan|52.89|21.39|6|2619|760255
it-malonno|IT09|Malonno|46.12|10.32|6|2619|3174137
it-nucleo-industriale-di-bazzano|IT01|Nucleo Industriale di Bazzano|42.34|13.47|6|2619|9036403
it-ameglia|IT08|Ameglia|44.07|9.97|6|2617|3183114
pl-miroslawiec|PL87|Mirosławiec|53.34|16.09|6|2616|3091700
it-sant-angelo-in-formis|IT04|Sant'Angelo in Formis|41.12|14.25|6|2616|3167446
it-montegiorgio|IT10|Montegiorgio|43.13|13.54|6|2616|3172901
it-pietramontecorvino|IT13|Pietramontecorvino|41.54|15.13|6|2615|3170789
it-corinaldo|IT10|Corinaldo|43.64|13.06|6|2614|3178094
it-arzago-d-adda|IT09|Arzago d'Adda|45.48|9.56|6|2613|6535156
it-dormelletto|IT12|Dormelletto|45.74|8.57|6|2613|6535443
pl-czerniejewo|PL86|Czerniejewo|52.43|17.49|6|2612|3101006
it-garessio|IT12|Garessio|44.21|8.02|6|2612|3176309
it-bettolle|IT16|Bettolle|43.21|11.8|6|2612|3182100
it-cintolese|IT16|Cintolese|43.85|10.83|6|2611|8948905
it-settimo|IT03|Settimo|39.39|16.24|6|2611|8948906
it-abbadia-lariana|IT09|Abbadia Lariana|45.9|9.34|6|2610|3183582
it-scerni|IT01|Scerni|42.1|14.57|6|2608|3166943
it-civitanova-alta|IT10|Civitanova Alta|43.32|13.68|6|2608|3178592
it-cordovado|IT06|Cordovado|45.84|12.89|6|2607|3178109
it-salerano-sul-lambro|IT09|Salerano sul Lambro|45.3|9.39|6|2607|6535718
it-fogliano|IT05|Fogliano|44.65|10.65|6|2607|8948907
pl-ryczow|PL77|Ryczów|49.98|19.55|6|2605|3086536
pl-mogilany|PL77|Mogilany|49.94|19.89|6|2605|3091528
pl-biala|PL79|Biała|50.39|17.66|6|2605|3103644
pl-lukowa|PL75|Łukowa|50.37|22.94|6|2604|765745
it-san-giovanni-ilarione|IT20|San Giovanni Ilarione|45.52|11.24|6|2604|3168245
it-peveragno|IT12|Peveragno|44.32|7.62|6|2604|3171074
it-cerreto-guidi|IT16|Cerreto Guidi|43.76|10.88|6|2602|3179035
it-garlate|IT09|Garlate|45.81|9.4|6|2602|6535351
pl-siennica|PL78|Siennica|52.09|21.62|6|2600|759282
pl-dlugie|PL80|Długie|49.58|22.04|6|2600|773250
pl-skawica|PL77|Skawica|49.68|19.62|6|2600|3085809
pl-bielsk|PL78|Bielsk|52.67|19.81|6|2600|3103411
pl-bialosliwie|PL86|Białośliwie|53.1|17.13|6|2600|3103545
pl-brzostek|PL80|Brzostek|49.88|21.41|6|2599|775110
it-talponada|IT20|Talponada|45.7|12.49|6|2599|8948908
pl-krupski-mlyn|PL83|Krupski Młyn|50.57|18.62|6|2598|3094597
it-salandra|IT02|Salandra|40.53|16.32|6|2598|3168695
it-leporano|IT13|Leporano|40.38|17.33|6|2598|3174865
it-marco|IT17|Marco|45.84|11.01|6|2597|3173987
it-correzzana|IT09|Correzzana|45.67|9.31|6|2595|6534938
pl-wolborz|PL74|Wolbórz|51.5|19.83|6|2594|3081496
it-besano|IT09|Besano|45.89|8.89|6|2594|3182116
pl-banino|PL82|Banino|54.39|18.41|5|2593|3103882
it-rilievo|IT15|Rilievo|37.92|12.54|5|2592|8948909
it-pramaggiore-blessaglia|IT20|Pramaggiore Blessaglia|45.81|12.73|5|2591|3217960
it-curinga|IT03|Curinga|38.83|16.31|5|2590|2524872
pl-mszana-gorna|PL77|Mszana Górna|49.66|20.1|5|2589|764275
it-artegna|IT06|Artegna|46.24|13.15|5|2588|3182782
it-faro-superiore|IT15|Faro Superiore|38.27|15.58|5|2586|2524792
it-pastorano|IT04|Pastorano|41.18|14.2|5|2586|6535742
it-monasterace-marina|IT03|Monasterace Marina|38.43|16.57|5|2585|2524265
it-san-biagio-di-callalta|IT20|San Biagio di Callalta|45.68|12.38|5|2584|3168521
it-arola-preazzano|IT04|Arola-Preazzano|40.63|14.43|5|2583|3182816
pl-koszyce-wielkie|PL77|Koszyce Wielkie|49.98|20.95|5|2581|7534583
it-san-nicolo-d-arcidano|IT14|San Nicolò d'Arcidano|39.68|8.64|5|2580|2523406
it-villagrande-strisaili|IT14|Villagrande Strisaili|39.96|9.51|5|2579|2522757
it-scaletta-zanclea|IT15|Scaletta Zanclea|38.05|15.47|5|2578|2523204
pl-brody|PL77|Brody|49.87|19.7|5|2577|3102616
it-verolengo|IT12|Verolengo|45.19|7.97|5|2575|3164529
it-filago|IT09|Filago|45.64|9.56|5|2575|6534964
it-rosia|IT16|Rosia|43.25|11.22|5|2573|3168933
it-madignano|IT09|Madignano|45.35|9.72|5|2573|3174354
it-foglianise|IT04|Foglianise|41.16|14.67|5|2573|3176879
it-buseto-palizzolo|IT15|Buseto Palizzolo|38|12.71|5|2573|6535661
it-caprarica-di-lecce|IT13|Caprarica di Lecce|40.26|18.24|5|2572|3180637
it-bucine|IT16|Bucine|43.48|11.61|5|2572|3181456
pl-moszczenica-74|PL74|Moszczenica|51.5|19.72|5|2571|3091371
it-ponte-a-poppi|IT16|Ponte a Poppi|43.73|11.77|5|2570|9036404
it-longare|IT20|Longare|45.48|11.61|5|2568|3174599
pl-leknica|PL76|Łęknica|51.54|14.74|5|2565|3093649
it-ururi|IT11|Ururi|41.82|15.02|5|2565|3165026
it-san-martino|IT05|San Martino|44.78|11.59|5|2565|3168048
it-cassina-rizzardi|IT09|Cassina Rizzardi|45.75|9.02|5|2565|6535117
it-bibione|IT20|Bibione|45.64|13.04|5|2564|3182057
it-vicari|IT15|Vicari|37.82|13.57|5|2563|2522774
it-gallo-tre-re-mezzana-corti|IT09|Gallo-Tre Re-Mezzana Corti|45.13|9.12|5|2563|8948910
it-carpignano-sesia|IT12|Carpignano Sesia|45.53|8.42|5|2562|3180441
it-brogliano|IT20|Brogliano|45.59|11.37|5|2562|6535004
it-muzza-di-cornegliano-laudense|IT09|Muzza di Cornegliano Laudense|45.28|9.47|5|2562|9036405
it-moconesi|IT08|Moconesi|44.42|9.21|5|2561|6534437
it-osigo|IT09|Osigo|45.88|9.3|5|2561|8948911
pl-przytkowice|PL77|Przytkowice|49.92|19.69|5|2560|3087771
it-grotte-di-castro|IT07|Grotte di Castro|42.68|11.87|5|2560|3175765
pl-rybno|PL85|Rybno|53.38|19.93|5|2558|3086574
it-romito-magra|IT08|Romito Magra|44.1|9.93|5|2558|8948912
it-fumane|IT20|Fumane|45.54|10.89|5|2557|3176489
it-cavalcaselle|IT20|Cavalcaselle|45.44|10.73|5|2557|8063841
pl-dziergowice|PL79|Dziergowice|50.24|18.29|5|2556|3099873
it-rossiglione|IT08|Rossiglione|44.56|8.67|5|2556|3168908
it-gallicano|IT16|Gallicano|44.06|10.44|5|2556|3176378
pl-gora-83|PL83|Góra|49.98|19.1|5|2554|3098901
it-monterosi|IT07|Monterosi|42.2|12.31|5|2554|3172772
it-gimigliano|IT03|Gimigliano|38.97|16.53|5|2552|2524610
it-arnesano|IT13|Arnesano|40.34|18.09|5|2552|3182822
pl-zarzecze|PL80|Zarzecze|50.53|22.2|5|2549|753760
it-portocannone|IT11|Portocannone|41.91|15.01|5|2549|3170104
it-pontida|IT09|Pontida|45.73|9.51|5|2549|3170198
it-blera|IT07|Blera|42.27|12.03|5|2549|3181983
it-valperga|IT12|Valperga|45.37|7.66|5|2548|3164768
it-staggia|IT16|Staggia|43.42|11.18|5|2548|3166214
it-domegge-di-cadore|IT20|Domegge di Cadore|46.46|12.41|5|2548|3177539
it-mazzano|IT09|Mazzano|45.52|10.35|5|2548|6534217
it-pianengo|IT09|Pianengo|45.4|9.69|5|2548|6535237
it-venticano|IT04|Venticano|41.05|14.91|5|2547|6534773
it-acqualagna|IT10|Acqualagna|43.63|12.68|5|2546|3183522
it-sirolo|IT10|Sirolo|43.52|13.61|5|2545|3166498
it-arzergrande|IT20|Arzergrande|45.27|12.05|5|2545|3182759
it-verderio-superiore|IT09|Verderio Superiore|45.67|9.44|5|2545|6535364
it-palazzolo-dello-stella|IT06|Palazzolo dello Stella|45.8|13.09|5|2544|3171625
it-mamoiada|IT14|Mamoiada|40.21|9.28|5|2544|3174120
pl-bialka|PL77|Białka|49.69|19.67|5|2542|3103645
it-pieve-ligure|IT08|Pieve Ligure|44.37|9.09|5|2542|3170739
pl-prostki|PL85|Prostki|53.7|22.43|5|2541|761262
it-montodine|IT09|Montodine|45.28|9.71|5|2541|3172657
pl-ludwikowice-klodzkie|PL72|Ludwikowice Kłodzkie|50.62|16.46|5|2540|3092757
pl-pasym|PL85|Pasym|53.65|20.79|5|2539|762588
it-bella|IT02|Bella|40.76|15.54|5|2539|3182232
it-castelminio|IT20|Castelminio|45.64|11.99|5|2539|8948914
pl-koszarawa|PL83|Koszarawa|49.64|19.4|5|2538|3095044
it-sanfre|IT12|Sanfrè|44.75|7.8|5|2538|3168358
it-postioma|IT20|Postioma|45.72|12.15|5|2538|3170033
pl-lipnica-mala|PL77|Lipnica Mała|49.52|19.63|5|2537|3093283
pl-koprzywnica|PL84|Koprzywnica|50.59|21.58|5|2536|768163
it-scafa|IT01|Scafa|42.27|14|5|2536|3167012
it-piasco|IT12|Piasco|44.56|7.44|5|2536|3170918
it-dro|IT17|Dro|45.96|10.91|5|2535|3177476
it-rovetta|IT09|Rovetta|45.89|9.98|5|2534|3168848
it-gaggino|IT09|Gaggino|45.81|8.96|5|2533|8948915
it-collefontana-fontana-liri-inferiore|IT07|Collefontana-Fontana Liri Inferiore|41.61|13.55|5|2532|3176820
it-luras|IT14|Luras|40.94|9.17|5|2531|3174437
it-montorfano|IT09|Montorfano|45.79|9.14|5|2531|6534428
it-vallerano|IT07|Vallerano|42.38|12.26|5|2530|3164833
it-caravate|IT09|Caravate|45.88|8.65|5|2530|3180579
pl-miedzno|PL83|Miedzno|50.97|18.98|5|2529|3091997
pl-frombork|PL85|Frombork|54.36|19.68|5|2529|3099634
it-mignagola|IT20|Mignagola|45.69|12.32|5|2529|3218797
pl-borek-wielkopolski|PL86|Borek Wielkopolski|51.92|17.24|5|2527|3102909
it-campegine|IT05|Campegine|44.78|10.53|5|2527|3181034
it-orsara-di-puglia|IT13|Orsara di Puglia|41.28|15.27|5|2522|3171914
pl-wola-batorska|PL77|Wola Batorska|50.05|20.27|5|2520|755327
pl-osie|PL73|Osie|53.6|18.34|5|2520|3089942
it-castel-guelfo-di-bologna|IT05|Castel Guelfo di Bologna|44.43|11.68|5|2520|3179671
it-giulianello|IT07|Giulianello|41.69|12.88|5|2519|3176057
it-molteno|IT09|Molteno|45.78|9.3|5|2518|3173205
it-antrodoco|IT07|Antrodoco|42.41|13.08|5|2517|3183018
it-san-marco-argentano|IT03|San Marco Argentano|39.56|16.12|5|2516|2523426
it-palmanova|IT06|Palmanova|45.91|13.31|5|2515|3171573
it-tufino|IT04|Tufino|40.96|14.57|5|2514|3165120
it-piedimonte-san-germano|IT07|Piedimonte San Germano|41.5|13.75|5|2513|3170842
it-castelbelforte|IT09|Castelbelforte|45.21|10.89|5|2513|6534992
it-baggiovara|IT05|Baggiovara|44.6|10.86|5|2513|7870564
it-santa-vittoria-d-alba|IT12|Santa Vittoria d'Alba|44.7|7.94|5|2512|3167352
pl-juszczyn|PL77|Juszczyn|49.69|19.69|5|2511|3097006
it-tarvisio|IT06|Tarvisio|46.51|13.59|5|2509|3165912
it-casoni|IT20|Casoni|45.76|11.81|5|2509|3179814
it-albiolo|IT09|Albiolo|45.81|8.94|5|2508|6535113
pl-tychowo|PL87|Tychowo|53.93|16.26|5|2507|3082916
it-falcone|IT15|Falcone|38.12|15.08|5|2506|2524801
it-santa-elisabetta|IT15|Santa Elisabetta|37.43|13.55|5|2505|2523353
it-riozzo|IT09|Riozzo|45.35|9.32|5|2505|8948916
it-chiuppano|IT20|Chiuppano|45.76|11.46|5|2504|3178767
pl-kotun|PL78|Kotuń|52.18|22.07|5|2503|767908
pl-grzechynia|PL77|Grzechynia|49.71|19.65|5|2503|3098182
it-camposanto|IT05|Camposanto|44.79|11.14|5|2503|3180916
it-longobucco|IT03|Longobucco|39.45|16.61|5|2501|2524367
pl-teresin|PL78|Teresin|52.2|20.42|5|2500|756939
pl-rzezawa|PL77|Rzezawa|49.99|20.52|5|2500|759722
pl-rokietnica|PL80|Rokietnica|49.9|22.64|5|2500|760404
pl-poreba-spytkowska|PL77|Poręba Spytkowska|49.94|20.55|5|2500|761461
pl-nienadowa|PL80|Nienadowa|49.83|22.43|5|2500|763914
pl-niebieszczany|PL80|Niebieszczany|49.5|22.16|5|2500|764036
pl-duczki|PL78|Duczki|52.36|21.29|5|2500|772873
pl-miescisko|PL86|Mieścisko|52.74|17.33|5|2500|3091874
pl-miekinia|PL72|Miękinia|51.19|16.74|5|2500|3091953
pl-karsin|PL82|Karsin|53.91|17.92|5|2500|3096558
pl-gardeja|PL82|Gardeja|53.61|18.95|5|2500|3099492
pl-dobre|PL73|Dobre|52.68|18.58|5|2500|3100355
pl-damaslawek|PL86|Damasławek|52.84|17.5|5|2500|3100677
pl-bralin|PL86|Bralin|51.29|17.9|5|2500|3102686
pl-boleslaw|PL77|Bolesław|50.3|19.48|5|2500|3102992
it-arcugnano-torri|IT20|Arcugnano-Torri|45.5|11.55|5|2499|3182903
it-loiano|IT05|Loiano|44.27|11.33|5|2498|3174629
pl-polomia|PL83|Połomia|49.99|18.55|5|2497|3088427
it-loreo|IT20|Loreo|45.06|12.19|5|2497|3174570
it-chiusa|IT17|Chiusa|46.64|11.57|5|2497|3178764
it-tiriolo|IT03|Tiriolo|38.94|16.51|5|2496|2522930
it-riva-ligure|IT08|Riva Ligure|43.84|7.88|5|2496|3169267
it-vidardo|IT09|Vidardo|45.26|9.4|5|2496|8948918
it-montemiletto|IT04|Montemiletto|41.01|14.9|5|2495|3172834
it-rombiolo|IT03|Rombiolo|38.6|16|5|2494|2523588
pl-wilkolaz|PL75|Wilkołaz|51.01|22.35|5|2493|755675
it-cerisano|IT03|Cerisano|39.28|16.18|5|2493|2525023
it-osoppo|IT06|Osoppo|46.26|13.08|5|2493|3171842
it-montemarciano|IT10|Montemarciano|43.64|13.31|5|2493|3172845
it-mazzano-romano|IT07|Mazzano Romano|42.21|12.4|5|2493|3173684
it-montesano-salentino|IT13|Montesano Salentino|39.98|18.32|5|2492|2524063
it-sant-onofrio|IT03|Sant'Onofrio|38.7|16.15|5|2491|2523258
it-morengo|IT09|Morengo|45.53|9.71|5|2491|6535176
it-borgo-santa-maria-immacolata|IT01|Borgo Santa Maria Immacolata|42.61|14.05|5|2491|8948919
it-badolato-marina|IT03|Badolato Marina|38.58|16.57|5|2490|2525633
it-pasiano|IT06|Pasiano|45.85|12.63|5|2490|3171431
pl-zaborze|PL77|Zaborze|50.02|19.24|5|2489|3081003
it-marina-di-vasto|IT01|Marina di Vasto|42.09|14.73|5|2489|7290694
it-ferla|IT15|Ferla|37.12|14.94|5|2488|2524775
it-verres|IT19|Verres|45.67|7.69|5|2488|3164519
it-cappone|IT10|Cappone|43.83|12.74|5|2488|8948920
it-lurano|IT09|Lurano|45.57|9.64|5|2486|6535174
it-borgarello|IT09|Borgarello|45.24|9.14|5|2485|6535208
it-meledo|IT20|Meledo|45.44|11.42|5|2484|8948921
pl-kozieglowy|PL83|Koziegłowy|50.6|19.16|5|2481|3094898
it-casciana-terme|IT16|Casciana Terme|43.53|10.62|5|2479|3179979
it-larderia|IT15|Larderia|38.14|15.5|5|2478|2524443
it-cortoghiana|IT14|Cortoghiana|39.21|8.47|5|2478|8531925
it-pozzolengo|IT09|Pozzolengo|45.41|10.63|5|2477|3169994
it-roccagorga|IT07|Roccagorga|41.53|13.16|5|2477|6535050
it-san-cipriano-picentino|IT04|San Cipriano Picentino|40.72|14.87|5|2475|3168475
pl-czarna|PL80|Czarna|50.07|21.26|5|2474|773966
it-lungro|IT03|Lungro|39.74|16.13|5|2473|2524356
it-breda|IT20|Breda|45.72|12.33|5|2472|3181586
it-campagnola|IT20|Campagnola|45.28|12|5|2470|3181057
it-casabona|IT03|Casabona|39.25|16.95|5|2469|2525328
pl-swierzawa|PL72|Świerzawa|51.01|15.9|5|2469|3084024
it-laces|IT17|Laces|46.62|10.86|5|2468|3175328
it-acquaviva-picena|IT10|Acquaviva Picena|42.94|13.82|5|2468|3183492
it-tollegno|IT12|Tollegno|45.59|8.05|5|2467|3165587
it-san-quirico-d-orcia|IT16|San Quirico d'Orcia|43.06|11.61|5|2467|3167783
it-borno|IT09|Borno|45.95|10.2|5|2467|3181727
it-valmorea|IT09|Valmorea|45.82|8.93|5|2467|6535758
pl-niedzwiada|PL80|Niedźwiada|49.99|21.52|5|2466|763989
it-serdiana|IT14|Serdiana|39.37|9.16|5|2466|2523156
pl-trzcinsko-zdroj|PL87|Trzcińsko Zdrój|52.96|14.61|5|2466|3083158
pl-torzym|PL76|Torzym|52.31|15.08|5|2466|3083264
it-casoli|IT01|Casoli|42.11|14.29|5|2466|3179828
it-stefanaconi|IT03|Stefanaconi|38.68|16.12|5|2466|6535378
it-arzana|IT14|Arzana|39.92|9.53|5|2465|2525664
it-frossasco|IT12|Frossasco|44.92|7.37|5|2464|6535393
it-caramagna-piemonte|IT12|Caramagna Piemonte|44.78|7.74|5|2464|6535846
pl-lipsk|PL81|Lipsk|53.73|23.4|5|2463|766142
it-saline-ioniche|IT03|Saline Ioniche|37.94|15.72|5|2463|2523547
pl-bisztynek|PL85|Bisztynek|54.09|20.9|5|2462|775886
it-roasio|IT12|Roasio|45.6|8.28|5|2462|3169216
it-pionca|IT20|Pionca|45.47|11.96|5|2462|8948923
it-desulo|IT14|Desulo|40.01|9.23|5|2460|6535331
pl-ksiazenice|PL83|Książenice|50.16|18.6|5|2459|3094361
it-corleto-perticara|IT02|Corleto Perticara|40.38|16.04|5|2459|3178090
it-semonte-casamorcia|IT18|Semonte-Casamorcia|43.37|12.53|5|2459|3180115
it-piano-di-mommio|IT16|Piano di Mommio|43.91|10.27|5|2457|9036357
it-nociglia|IT13|Nociglia|40.04|18.33|5|2456|3172239
it-crepaldo|IT20|Crepaldo|45.59|12.7|5|2455|3218002
it-lambrugo|IT09|Lambrugo|45.76|9.24|5|2455|6535126
it-roccavione|IT12|Roccavione|44.31|7.48|5|2454|3169122
pl-mogielnica|PL78|Mogielnica|51.69|20.72|5|2453|764502
pl-niegowonice|PL83|Niegowonice|50.39|19.42|5|2453|3090990
it-torri-del-benaco|IT20|Torri del Benaco|45.61|10.69|5|2453|3165395
pl-zabludow|PL81|Zabłudów|53.01|23.34|5|2452|754331
it-decollatura|IT03|Decollatura|39.05|16.36|5|2452|2524863
it-comunanza|IT10|Comunanza|42.96|13.41|5|2452|3178221
it-citta-sant-angelo|IT01|Città Sant'Angelo|42.51|14.06|5|2451|3178613
it-valbrona|IT09|Valbrona|45.88|9.3|5|2451|6534484
it-occhieppo-superiore|IT12|Occhieppo Superiore|45.56|8.01|5|2450|3172130
it-budoia|IT06|Budoia|46.04|12.53|5|2449|3181446
pl-wydminy|PL85|Wydminy|53.98|22.03|5|2448|754652
it-petrona|IT03|Petronà|39.04|16.76|5|2448|2523817
it-cinto-caomaggiore|IT20|Cinto Caomaggiore|45.83|12.78|5|2448|3178664
it-bronzolo|IT17|Bronzolo|46.4|11.32|5|2448|3181504
it-padernello|IT20|Padernello|45.68|12.13|5|2448|3218803
pl-olpiny|PL77|Ołpiny|49.81|21.2|5|2447|763249
it-taverna-03|IT03|Taverna|39.02|16.58|5|2446|2522969
pl-pruchna|PL83|Pruchna|49.87|18.68|5|2446|3088067
pl-radwanice|PL72|Radwanice|51.05|17.11|5|2446|7576424
it-stazione|IT10|Stazione|43.5|13.15|5|2446|8948924
it-poggio-dei-pini|IT14|Poggio dei Pini|39.15|8.97|5|2444|8948925
pl-kobylanka|PL77|Kobylanka|49.67|21.22|5|2443|768940
it-biccari|IT13|Biccari|41.4|15.2|5|2443|3182056
it-traona|IT09|Traona|46.15|9.53|5|2441|3165319
it-lucino|IT09|Lucino|45.78|9.04|5|2441|8948926
it-ali-terme|IT15|Alì Terme|38.01|15.42|5|2440|6535664
it-pietragalla|IT02|Pietragalla|40.75|15.87|5|2439|3170801
it-favignana|IT15|Favignana|37.93|12.33|5|2438|2524780
it-ribolla|IT16|Ribolla|42.97|11.04|5|2438|3169437
it-castellina-scalo|IT16|Castellina Scalo|43.4|11.21|5|2437|6544019
pl-gorzyce-83|PL83|Gorzyce|49.96|18.4|5|2435|3098709
it-lurago-marinone|IT09|Lurago Marinone|45.7|8.98|5|2434|3174438
it-pezzano-filetta|IT04|Pezzano-Filetta|40.7|14.87|5|2434|8948927
it-francavilla-marittima|IT03|Francavilla Marittima|39.82|16.39|5|2433|2524706
it-sant-arcangelo|IT02|Sant'Arcangelo|40.25|16.27|5|2432|3167374
it-bussi-sul-tirino|IT01|Bussi sul Tirino|42.21|13.83|5|2432|3181361
it-toirano|IT08|Toirano|44.13|8.21|5|2430|3165601
it-naz-sciaves|IT17|Naz-Sciaves|46.77|11.67|5|2430|3166910
it-chiusa-di-pesio|IT12|Chiusa di Pesio|44.33|7.67|5|2429|3178761
it-scannabue-cascine-capri|IT09|Scannabue-Cascine Capri|45.39|9.59|5|2426|8948929
it-soriano-calabro|IT03|Soriano Calabro|38.6|16.22|5|2424|2523052
pl-drawno|PL87|Drawno|53.22|15.76|5|2423|3100148
it-caltrano|IT20|Caltrano|45.77|11.46|5|2422|3181166
pl-herby|PL83|Herby|50.75|18.89|5|2421|3098007
it-veroli|IT07|Veroli|41.69|13.42|5|2419|3164528
pl-jozefow-75|PL75|Józefów|50.48|23.05|5|2418|770005
it-luzzi|IT03|Luzzi|39.45|16.29|5|2418|2524352
it-villa-pedergnano|IT09|Villa Pedergnano|45.59|9.99|5|2418|3164167
it-berzo-inferiore|IT09|Berzo Inferiore|45.93|10.28|5|2418|3182120
it-varano-borghi|IT09|Varano Borghi|45.77|8.7|5|2418|6534924
pl-stawiski|PL81|Stawiski|53.38|22.15|5|2417|758238
it-ponte-san-marco|IT09|Ponte San Marco|45.48|10.41|5|2417|7910954
it-taverne-d-arbia|IT16|Taverne D'Arbia|43.29|11.39|5|2416|3165884
it-monte-migliore-la-selvotta|IT07|Monte Migliore La Selvotta|41.72|12.5|5|2416|8948930
it-gravellona|IT09|Gravellona|45.33|8.76|5|2415|3175865
it-padule-san-marco|IT18|Padule-San Marco|43.33|12.61|5|2413|9036358
it-massenzatico|IT05|Massenzatico|44.73|10.7|5|2411|3173747
it-cittaducale|IT07|Cittaducale|42.39|12.95|5|2411|3178617
pl-radkow|PL72|Radków|50.5|16.4|5|2410|3087535
it-castagnole-delle-lanze|IT12|Castagnole delle Lanze|44.75|8.15|5|2410|3179755
it-santa-maria-di-sala|IT20|Santa Maria di Sala|45.51|12.04|5|2408|3167543
it-ponte-taro|IT05|Ponte Taro|44.83|10.21|5|2408|3170214
pl-pielgrzymowice|PL83|Pielgrzymowice|49.91|18.65|5|2407|3089114
it-magliano|IT13|Magliano|40.34|18.06|5|2407|3174265
it-casole-bruzio|IT03|Casole Bruzio|39.28|16.33|5|2404|2525113
it-sant-agata-sul-santerno|IT05|Sant'Agata sul Santerno|44.44|11.86|5|2404|3167643
it-golasecca|IT09|Golasecca|45.7|8.66|5|2404|3176012
it-caldine|IT16|Caldine|43.83|11.3|5|2404|8948931
it-graffignana|IT09|Graffignana|45.21|9.45|5|2402|6535367
pl-wysoka-80|PL80|Wysoka|50.04|22.26|5|2400|754509
pl-trzcinica|PL80|Trzcinica|49.74|21.42|5|2400|756709
pl-lubenia|PL80|Lubenia|49.93|21.93|5|2400|765914
pl-zlotniki-kujawskie|PL73|Złotniki Kujawskie|52.9|18.15|5|2400|3080083
pl-przytoczna|PL76|Przytoczna|52.58|15.68|5|2400|3087769
pl-popielow|PL79|Popielów|50.83|17.74|5|2400|3088324
pl-ludzmierz|PL77|Ludźmierz|49.47|19.98|5|2400|3092742
pl-doruchow|PL86|Doruchów|51.42|18.08|5|2400|3100162
pl-budzow|PL77|Budzów|49.78|19.67|5|2400|3102172
it-rovito|IT03|Rovito|39.31|16.32|5|2398|2523571
it-viggiano|IT02|Viggiano|40.34|15.9|5|2397|3164374
it-santa-maria-la-fossa|IT04|Santa Maria la Fossa|41.09|14.13|5|2397|3167531
it-lugo-di-vicenza|IT20|Lugo di Vicenza|45.75|11.53|5|2397|6534661
pl-podwilk|PL77|Podwilk|49.55|19.74|5|2396|3088574
pl-ciezkowice|PL77|Ciężkowice|49.79|20.97|5|2395|774116
it-santu-lussurgiu|IT14|Santu Lussurgiu|40.14|8.66|5|2394|3167233
it-san-giuliano-terme|IT16|San Giuliano Terme|43.76|10.44|5|2394|3168221
it-orroli|IT14|Orroli|39.69|9.25|5|2392|2523958
pl-ujsoly|PL83|Ujsoły|49.48|19.14|5|2392|3082837
it-guardamiglio|IT09|Guardamiglio|45.11|9.68|5|2392|3175716
it-castell-arquato|IT05|Castell'Arquato|44.85|9.87|5|2392|3179642
it-giovo|IT17|Giovo|46.16|11.15|5|2392|6534575
it-piangipane|IT05|Piangipane|44.42|12.09|5|2391|3170975
it-campoformido|IT06|Campoformido|46.02|13.16|5|2391|3180971
it-storo|IT17|Storo|45.85|10.58|5|2390|3166123
it-magugnano|IT20|Magugnano|45.7|10.76|5|2390|3174233
it-tramutola|IT02|Tramutola|40.32|15.79|5|2388|3165324
it-moiano-04|IT04|Moiano|41.08|14.54|5|2387|3173311
it-isola-rizza|IT20|Isola Rizza|45.29|11.2|5|2387|6535574
it-san-lorenzo-del-vallo|IT03|San Lorenzo del Vallo|39.67|16.3|5|2386|2523438
it-palombaio|IT13|Palombaio|41.07|16.61|5|2386|3171560
it-settala|IT09|Settala|45.45|9.39|5|2384|6535151
it-moricone|IT07|Moricone|42.12|12.77|5|2383|3172593
it-covolo-levada|IT20|Covolo-Levada|45.85|12.01|5|2383|3218548
it-manesseno|IT08|Manesseno|44.48|8.93|5|2383|8948932
it-muzzana-del-turgnano|IT06|Muzzana del Turgnano|45.82|13.13|5|2382|3172406
it-giammoro|IT15|Giammoro|38.2|15.31|5|2382|8948933
pl-maniowy|PL77|Maniowy|49.46|20.26|5|2380|765274
it-funes|IT17|Funes|46.64|11.68|5|2379|6534780
it-cusago|IT09|Cusago|45.45|9.04|5|2379|6535770
it-trebbo|IT05|Trebbo|44.56|11.32|5|2379|6692147
it-sospiro|IT09|Sospiro|45.11|10.16|5|2378|3166343
pl-dobroszyce|PL72|Dobroszyce|51.27|17.34|5|2376|3100306
it-mirabella-eclano|IT04|Mirabella Eclano|41.04|15|5|2375|3173383
it-nocelleto|IT04|Nocelleto|41.17|14.02|5|2374|3172246
it-piediripa|IT10|Piediripa|43.28|13.49|5|2374|8948934
it-dobbiaco|IT17|Dobbiaco|46.73|12.22|5|2373|3177571
it-cerro-al-lambro|IT09|Cerro al Lambro|45.33|9.34|5|2373|6535769
it-lungavilla|IT09|Lungavilla|45.04|9.08|5|2371|3174463
pl-rychwal|PL86|Rychwał|52.07|18.17|5|2370|3086541
pl-czlopa|PL87|Człopa|53.09|16.12|5|2370|3100936
it-vezzano-sul-crostolo|IT05|Vezzano sul Crostolo|44.6|10.54|5|2370|3164450
it-calcara|IT05|Calcara|44.55|11.13|5|2370|3181233
it-torretta|IT03|Torretta|39.45|17.04|5|2369|2522892
it-valla|IT20|Vallà|45.71|11.93|5|2368|3164904
it-passo-di-treia|IT10|Passo di Treia|43.29|13.33|5|2368|3171408
it-brembio|IT09|Brembio|45.21|9.57|5|2367|3181575
it-villanova-monteleone|IT14|Villanova Monteleone|40.5|8.47|5|2363|3164177
it-asciano-16|IT16|Asciano|43.75|10.47|5|2363|8948935
it-cavriana|IT09|Cavriana|45.35|10.6|5|2362|3179253
pl-dobrzany|PL87|Dobrzany|53.36|15.43|5|2360|3100297
it-bibiana|IT12|Bibiana|44.8|7.29|5|2360|6535386
it-santa-maria-di-non|IT20|Santa Maria di Non|45.51|11.85|5|2360|8948936
it-stia|IT16|Stia|43.8|11.71|5|2359|3166150
it-coriano|IT05|Coriano|43.97|12.6|5|2359|3178097
it-orzivecchi|IT09|Orzivecchi|45.42|9.96|5|2358|3171868
it-brenzone|IT20|Brenzone|45.7|10.76|5|2358|6534598
it-fornaci-di-barga|IT16|Fornaci di Barga|44.05|10.47|5|2357|3176711
it-castion|IT20|Castion|46.12|12.24|5|2357|3219541
it-varago|IT20|Varago|45.74|12.31|5|2356|3164720
it-moniga-del-garda|IT09|Moniga del Garda|45.53|10.54|5|2356|3173139
it-paravati|IT03|Paravati|38.59|16.06|5|2354|2523880
pl-miedzyborz|PL72|Międzybórz|51.4|17.67|5|2354|3091991
it-besenello|IT17|Besenello|45.94|11.11|5|2354|3182114
it-vallecorsa|IT07|Vallecorsa|41.44|13.41|5|2353|3164863
it-monte-cremasco|IT09|Monte Cremasco|45.37|9.57|5|2353|6535236
pl-siedliska|PL77|Siedliska|49.87|21|5|2351|759399
it-pian-di-sco|IT16|Pian di Scò|43.64|11.55|5|2351|3170997
pl-lyse|PL78|Łyse|53.36|21.56|5|2350|765642
it-padulle|IT05|Padulle|44.63|11.28|5|2350|3171713
it-velo-d-astico|IT20|Velo d'Astico|45.79|11.37|5|2350|6534613
it-tuenno|IT17|Tuenno|46.33|11.02|5|2349|3165122
it-orune|IT14|Orune|40.41|9.37|5|2349|3171878
it-ciano-d-enza|IT05|Ciano d'Enza|44.6|10.41|5|2349|3178736
it-porto-valtravaglia|IT09|Porto Valtravaglia|45.96|8.68|5|2347|3170068
it-colugna|IT06|Colugna|46.09|13.2|5|2346|3220017
it-guardavalle-marina|IT03|Guardavalle Marina|38.48|16.58|5|2346|8948937
it-cesaro|IT15|Cesarò|37.84|14.71|5|2345|2525015
pl-zbroslawice|PL83|Zbrosławice|50.42|18.75|5|2345|3080457
pl-gnojnik|PL77|Gnojnik|49.89|20.61|5|2344|772023
pl-zarki-letnisko|PL83|Żarki-Letnisko|50.62|19.28|5|2344|7534282
pl-kamien-krajenski|PL73|Kamień Krajeński|53.53|17.52|5|2342|3096791
it-rosignano-marittimo|IT16|Rosignano Marittimo|43.41|10.47|5|2342|3168931
it-miglionico|IT02|Miglionico|40.57|16.5|5|2342|3173444
it-comerio|IT09|Comerio|45.84|8.74|5|2342|3178237
pl-laszczow|PL75|Łaszczów|50.53|23.73|5|2341|766692
pl-waksmund|PL77|Waksmund|49.48|20.08|5|2340|756227
pl-zelistrzewo|PL82|Żelistrzewo|54.68|18.42|5|2340|3080302
pl-wiazow|PL72|Wiązów|50.81|17.2|5|2340|3082411
it-san-martino-al-cimino|IT07|San Martino al Cimino|42.37|12.13|5|2340|3168034
it-pernumia|IT20|Pernumia|45.26|11.79|5|2339|3171199
it-tocco-da-casauria|IT01|Tocco da Casauria|42.21|13.92|5|2338|3165615
it-roccamonfina|IT04|Roccamonfina|41.29|13.98|5|2338|3169165
it-osteria-nuova|IT05|Osteria Nuova|44.58|11.24|5|2338|8948938
pl-milomlyn|PL85|Miłomłyn|53.76|19.84|5|2336|3091763
pl-dobra-87|PL87|Dobra|53.59|15.31|5|2336|3100363
it-remedello-di-sopra|IT09|Remedello di Sopra|45.28|10.37|5|2336|3169501
pl-szepietowo|PL81|Szepietowo|52.87|22.54|5|2335|757335
pl-trzciel|PL76|Trzciel|52.37|15.87|5|2335|3083177
it-cavernago|IT09|Cavernago|45.63|9.77|5|2335|6535163
it-positano|IT04|Positano|40.63|14.48|5|2334|3170051
it-stroncone|IT18|Stroncone|42.51|12.65|5|2332|3166083
it-calasetta|IT14|Calasetta|39.11|8.37|5|2331|2525460
pl-olsztyn-83|PL83|Olsztyn|50.75|19.27|5|2331|3090104
it-montefano|IT10|Montefano|43.41|13.44|5|2331|3172935
it-selino-basso|IT09|Selino Basso|45.81|9.53|5|2329|8948940
it-soveria-mannelli|IT03|Soveria Mannelli|39.08|16.38|5|2328|2523043
it-poiana-maggiore|IT20|Poiana Maggiore|45.29|11.5|5|2328|3170414
it-castelbello-ciardes|IT17|Castelbello-Ciardes|46.63|10.91|5|2328|3179737
it-cafasse|IT12|Cafasse|45.25|7.52|5|2328|6535388
it-montallegro|IT15|Montallegro|37.39|13.35|5|2327|2524078
it-acquanegra-sul-chiese|IT09|Acquanegra sul Chiese|45.16|10.43|5|2327|3183518
it-paulilatino|IT14|Paulilatino|40.08|8.76|5|2326|3171371
it-costa-di-rovigo|IT20|Costa di Rovigo|45.05|11.7|5|2326|3177905
it-caselle-lurani|IT09|Caselle Lurani|45.28|9.36|5|2326|3179912
it-bagnoregio|IT07|Bagnoregio|42.63|12.09|5|2326|3182494
it-longara|IT05|Longara|44.57|11.3|5|2326|8948941
it-basilicanova|IT05|Basilicanova|44.7|10.35|5|2325|3182307
it-nuraminis|IT14|Nuraminis|39.44|9.01|5|2324|2523987
it-pecetto|IT12|Pecetto|45.02|7.75|5|2323|3171351
pl-raczki|PL81|Raczki|53.99|22.78|5|2322|760825
pl-zurowa|PL77|Żurowa|49.83|21.17|5|2321|753037
it-villa-del-conte|IT20|Villa del Conte|45.58|11.86|5|2320|3164266
it-monsano|IT10|Monsano|43.56|13.25|5|2318|3173125
it-belfiore|IT20|Belfiore|45.38|11.21|5|2318|3182242
it-alfianello|IT09|Alfianello|45.27|10.15|5|2318|6534530
pl-miedziana-gora|PL84|Miedziana Góra|50.94|20.55|5|2317|764880
it-gavi|IT12|Gavi|44.69|8.81|5|2317|3176269
it-tavullia|IT10|Tavullia|43.9|12.75|5|2315|3165862
it-ardesio|IT09|Ardesio|45.94|9.93|5|2315|3182893
pl-piekielnik|PL77|Piekielnik|49.48|19.77|5|2314|3089123
it-voltana|IT05|Voltana|44.54|11.94|5|2314|3163964
it-san-gregorio|IT20|San Gregorio|45.34|11.3|5|2313|8948942
pl-mrzezino|PL82|Mrzezino|54.65|18.43|5|2312|3091332
it-san-lorenzo-in-campo|IT10|San Lorenzo in Campo|43.6|12.94|5|2311|3168113
it-beregazzo-con-figliaro|IT09|Beregazzo con Figliaro|45.78|8.94|5|2310|6534463
it-torretta-15|IT15|Torretta|38.13|13.24|5|2308|2522893
it-sternatia|IT13|Sternatia|40.22|18.23|5|2308|3166161
it-colognola-ai-colli|IT20|Colognola ai Colli|45.43|11.18|5|2308|6534655
it-ottana|IT14|Ottana|40.23|9.04|5|2307|3171782
it-caselle-20b|IT20|Caselle|45.75|11.98|5|2307|3179916
it-varzi|IT09|Varzi|44.82|9.2|5|2306|3164685
it-tuoro-sul-trasimeno|IT18|Tuoro sul Trasimeno|43.21|12.07|5|2306|3165106
it-caprino|IT09|Caprino|45.75|9.49|5|2305|3180612
it-villar-dora|IT12|Villar Dora|45.11|7.38|5|2305|6535827
it-morciano-di-leuca|IT13|Morciano di Leuca|39.85|18.31|5|2304|2524055
it-roccastrada|IT16|Roccastrada|43.01|11.17|5|2301|3169128
pl-trzciana|PL80|Trzciana|50.07|21.84|5|2300|756735
pl-padew-narodowa|PL80|Padew Narodowa|50.44|21.5|5|2300|762734
pl-dywity|PL85|Dywity|53.84|20.48|5|2300|772768
pl-wola-radziszowska|PL77|Wola Radziszowska|49.91|19.79|5|2300|3081525
pl-pruszcz|PL73|Pruszcz|53.33|18.2|5|2300|3088033
pl-niechanowo|PL86|Niechanowo|52.47|17.68|5|2300|3091058
pl-gorzow-slaski|PL79|Gorzów Śląski|51.03|18.42|5|2300|3098723
pl-branice|PL79|Branice|50.05|17.79|5|2300|3102679
pl-bienkowka|PL77|Bieńkówka|49.78|19.77|5|2300|3103391
it-moena|IT17|Moena|46.38|11.66|5|2300|3173325
it-castelliri|IT07|Castelliri|41.68|13.54|5|2300|3179620
it-treia|IT10|Treia|43.31|13.31|5|2299|3165261
it-sarentino|IT17|Sarentino|46.64|11.35|5|2299|3167131
it-robassomero|IT12|Robassomero|45.2|7.57|5|2298|3169215
it-san-liberale|IT20|San Liberale|45.55|12.34|5|2298|3219027
pl-paniowki|PL83|Paniówki|50.23|18.78|5|2297|3089496
it-carpignano-salentino|IT13|Carpignano Salentino|40.2|18.34|5|2297|3180442
it-borgo-d-ale|IT12|Borgo d'Ale|45.35|8.05|5|2297|3181809
it-capriano|IT09|Capriano|45.72|9.26|5|2296|8948943
it-ternate|IT09|Ternate|45.79|8.7|5|2295|3165772
it-medolago|IT09|Medolago|45.67|9.5|5|2295|3173658
it-galta|IT20|Galta|45.39|12.02|5|2295|8948944
it-chiusi|IT16|Chiusi|43.01|11.95|5|2294|3178754
it-casalmaiocco|IT09|Casalmaiocco|45.35|9.37|5|2294|3180176
it-montan-angelin-arensod|IT19|Montan-Angelin-Arensod|45.73|7.28|5|2293|8948945
it-villafranca-d-asti|IT12|Villafranca d'Asti|44.92|8.03|5|2289|3164243
it-san-gervasio-bresciano|IT09|San Gervasio Bresciano|45.31|10.15|5|2288|3168338
it-premana|IT09|Premana|46.05|9.42|5|2288|3169863
it-maugeri|IT15|Maugeri|37.59|15.12|5|2285|8948946
it-orvieto-scalo|IT18|Orvieto Scalo|42.72|12.13|5|2285|9036359
pl-przystajn|PL83|Przystajń|50.88|18.69|5|2283|3087782
it-polverara|IT20|Polverara|45.31|11.95|5|2283|3170359
it-san-candido|IT17|San Candido|46.73|12.28|5|2282|3168508
it-san-demetrio-corone|IT03|San Demetrio Corone|39.57|16.36|5|2281|2523500
it-tesero|IT17|Tesero|46.29|11.51|5|2281|3165730
it-capriglia-irpina|IT04|Capriglia Irpina|40.96|14.78|5|2281|3180620
it-dolzago|IT09|Dolzago|45.77|9.34|5|2281|6535697
it-cavagnolo|IT12|Cavagnolo|45.15|8.05|5|2281|6535867
it-solarussa|IT14|Solarussa|39.95|8.67|5|2280|2523064
it-poggio-moiano|IT07|Poggio Moiano|42.2|12.88|5|2279|3170455
it-foglizzo|IT12|Foglizzo|45.27|7.82|5|2278|3176869
pl-lubichowo|PL82|Lubichowo|53.85|18.4|5|2276|3092988
it-villanova-05|IT05|Villanova|44.5|11.43|5|2276|3164191
it-felizzano|IT12|Felizzano|44.9|8.44|5|2276|3177123
it-gragnano-trebbiense|IT05|Gragnano Trebbiense|45.01|9.57|5|2274|3175950
it-prata-di-principato-ultra|IT04|Prata di Principato Ultra|40.99|14.84|5|2273|3169934
it-montedecoro|IT04|Montedecoro|41.03|14.42|5|2273|8948947
it-arbatax|IT14|Arbatax|39.93|9.71|5|2272|2525691
it-san-gregorio-d-ippona|IT03|San Gregorio d'Ippona|38.65|16.1|5|2271|2523447
it-villaspeciosa|IT14|Villaspeciosa|39.31|8.93|5|2269|2522724
pl-kaliska|PL82|Kaliska|53.91|18.22|5|2268|3096885
pl-dobrzyn-nad-wisla|PL73|Dobrzyń nad Wisłą|52.64|19.32|5|2268|3100266
it-minervino-di-lecce|IT13|Minervino di Lecce|40.09|18.42|5|2268|3173405
it-dodici-morelli|IT05|Dodici Morelli|44.79|11.29|5|2267|8948948
it-chianchitta-pallio|IT15|Chianchitta-Pallio|37.82|15.25|5|2267|9036360
it-galtelli|IT14|Galtellì|40.38|9.61|5|2266|3176349
it-sant-andrea-in-casale|IT05|Sant'Andrea in Casale|43.93|12.65|5|2263|3167480
it-monteparano|IT13|Monteparano|40.44|17.41|5|2263|3172808
it-accadia|IT13|Accadia|41.16|15.33|5|2262|3183557
it-ospedaletto|IT20|Ospedaletto|45.66|12.08|5|2261|3171835
it-marene|IT12|Marene|44.66|7.73|5|2261|3173971
it-passo-di-mirabella-pianopantano|IT04|Passo di Mirabella-Pianopantano|41.05|15.02|5|2260|3171410
it-montecchia-di-crosara|IT20|Montecchia di Crosara|45.48|11.25|5|2260|3172990
it-bobbio|IT05|Bobbio|44.77|9.38|5|2260|3181970
pl-czchow|PL77|Czchów|49.84|20.68|5|2256|773832
it-oulx|IT12|Oulx|45.04|6.83|5|2256|3171772
it-giacciano-con-baruchella|IT20|Giacciano con Baruchella|45.07|11.45|5|2255|3182328
it-carchitti|IT07|Carchitti|41.79|12.83|5|2255|8948949
pl-stanowice|PL83|Stanowice|50.13|18.67|5|2254|3084978
it-fabrizia|IT03|Fabrizia|38.49|16.3|5|2251|2524808
it-trichiana|IT20|Trichiana|46.08|12.14|5|2250|3219557
it-credaro|IT09|Credaro|45.66|9.93|5|2250|6535166
it-grumolo-delle-abbadesse|IT20|Grumolo delle Abbadesse|45.52|11.67|5|2249|3175745
it-brugine|IT20|Brugine|45.3|11.99|5|2249|3181494
it-montelabbate|IT10|Montelabbate|43.85|12.79|5|2248|3172883
it-sanza|IT04|Sanza|40.24|15.55|5|2247|3167169
it-annone-di-brianza|IT09|Annone di Brianza|45.8|9.33|5|2244|3183050
pl-godziszow|PL75|Godziszów|50.75|22.5|5|2242|771985
it-ormelle|IT20|Ormelle|45.78|12.42|5|2242|3218409
it-zoppola|IT06|Zoppola|45.97|12.77|5|2241|3163846
it-ghiffa|IT12|Ghiffa|45.95|8.6|5|2241|3176170
pl-zalas|PL77|Zalas|50.08|19.62|5|2240|3080807
it-rauscedo-domanins|IT06|Rauscedo-Domanins|46.04|12.82|5|2240|3169569
pl-pietrowice-wielkie|PL83|Pietrowice Wielkie|50.08|18.09|5|2239|3089057
pl-polajewo|PL86|Połajewo|52.8|16.73|5|2237|3088504
it-barzago|IT09|Barzago|45.76|9.31|5|2236|6535690
pl-szerzyny|PL77|Szerzyny|49.81|21.25|5|2235|757322
it-carrara-pontenuovo|IT07|Carrara-Pontenuovo|41.54|12.95|5|2235|8948950
pl-filipow|PL81|Filipów|54.18|22.62|5|2234|772528
pl-kisielice|PL85|Kisielice|53.61|19.26|5|2234|3096208
pl-bachowice|PL77|Bachowice|49.96|19.49|5|2234|3103971
it-area-produttiva|IT07|Area Produttiva|41.68|12.51|5|2234|8948951
it-lierna|IT09|Lierna|45.96|9.31|5|2232|3174737
pl-jerzmanowice|PL77|Jerzmanowice|50.21|19.75|5|2230|3097219
it-contigliano|IT07|Contigliano|42.41|12.77|5|2230|3178169
pl-bodzentyn|PL84|Bodzentyn|50.94|20.96|5|2228|775736
it-pieve-santo-stefano|IT16|Pieve Santo Stefano|43.67|12.04|5|2228|3170733
it-brembilla|IT09|Brembilla|45.82|9.6|5|2228|3181576
it-frascineto|IT03|Frascineto|39.83|16.26|5|2227|2524702
it-trivignano|IT20|Trivignano|45.53|12.19|5|2227|3219036
it-chignolo-po|IT09|Chignolo Po|45.15|9.48|5|2227|6534978
pl-obrzycko|PL86|Obrzycko|52.7|16.53|5|2226|3090364
it-meduna-di-livenza|IT20|Meduna di Livenza|45.82|12.63|5|2226|3217939
it-mammola|IT03|Mammola|38.36|16.24|5|2225|2524311
it-albuzzano|IT09|Albuzzano|45.19|9.27|5|2225|3183306
it-pieve-porto-morone|IT09|Pieve Porto Morone|45.11|9.44|5|2224|3170736
it-pescasseroli|IT01|Pescasseroli|41.8|13.79|5|2224|3171159
it-imbersago|IT09|Imbersago|45.71|9.44|5|2224|6535352
it-montemerlo|IT20|Montemerlo|45.38|11.71|5|2224|6639636
it-varapodio|IT03|Varapodio|38.32|15.98|5|2223|2522795
pl-godziszka|PL83|Godziszka|49.71|19.08|5|2222|3099062
pl-grodzisko-gorne|PL80|Grodzisko Górne|50.19|22.44|5|2221|771392
it-irgoli|IT14|Irgoli|40.41|9.63|5|2221|3175474
it-gargnano|IT09|Gargnano|45.69|10.66|5|2221|3176304
it-cesana-brianza|IT09|Cesana Brianza|45.82|9.3|5|2221|6535694
pl-lukowica|PL77|Łukowica|49.61|20.48|5|2220|765736
it-escalaplano|IT14|Escalaplano|39.63|9.35|5|2220|2524814
it-sandra|IT20|Sandrà|45.46|10.79|5|2219|7304054
it-celico|IT03|Celico|39.31|16.34|5|2218|2525038
it-lentigione-sorbolo-a-mane|IT05|Lentigione-Sorbolo a Mane|44.87|10.48|5|2218|3174884
it-amorosi|IT04|Amorosi|41.2|14.47|5|2218|3183106
it-leivi|IT08|Leivi|44.35|9.31|5|2218|3224664
it-ischia-di-castro|IT07|Ischia di Castro|42.54|11.76|5|2217|3175454
it-san-ciro-ulmi-filci|IT15|San Ciro-Ulmi-Filci|37.83|12.78|5|2214|2522830
it-san-giorgio-canavese|IT12|San Giorgio Canavese|45.34|7.8|5|2214|3168307
it-loiri-porto-san-paolo|IT14|Loiri Porto San Paolo|40.84|9.5|5|2214|3174628
it-acerenza|IT02|Acerenza|40.79|15.94|5|2214|3183546
pl-wysoka-glogowska|PL80|Wysoka Głogowska|50.16|22.02|5|2213|754508
it-nimis|IT06|Nimis|46.21|13.27|5|2213|3172259
pl-suchowola|PL81|Suchowola|53.58|23.11|5|2211|757850
pl-kowale-oleckie|PL85|Kowale Oleckie|54.16|22.42|5|2209|767883
it-mandas|IT14|Mandas|39.66|9.13|5|2209|2524306
pl-bialy-bor|PL87|Biały Bór|53.9|16.84|5|2209|3103531
it-formica|IT05|Formica|44.47|11.01|5|2209|8948952
pl-konskowola|PL75|Końskowola|51.41|22.05|5|2208|768217
it-ponte-di-barbarano|IT20|Ponte di Barbarano|45.39|11.58|5|2208|3170271
it-belvedere-spinello|IT03|Belvedere Spinello|39.21|16.89|5|2207|2525568
pl-nowa-wies-wielka|PL73|Nowa Wieś Wielka|52.97|18.09|5|2207|3090673
it-sedilo|IT14|Sedilo|40.17|8.92|5|2207|3166825
pl-ostrow-lubelski|PL75|Ostrów Lubelski|51.49|22.85|5|2206|762851
pl-somonino|PL82|Somonino|54.28|18.2|5|2206|3085159
it-borgo-tossignano|IT05|Borgo Tossignano|44.28|11.6|5|2206|3181747
it-sant-alberto|IT05|Sant'Alberto|44.54|12.16|5|2205|3167624
it-baganzola|IT05|Baganzola|44.86|10.31|5|2205|8948953
pl-jedwabne|PL81|Jedwabne|53.29|22.3|5|2204|770149
pl-prusice|PL72|Prusice|51.37|16.96|5|2203|3088060
it-oltrona-di-san-mamette|IT09|Oltrona di San Mamette|45.76|8.98|5|2203|3172032
it-chiesa-in-valmalenco|IT09|Chiesa in Valmalenco|46.27|9.85|5|2203|3178808
it-aurisina|IT06|Aurisina|45.75|13.67|5|2202|3182674
it-pietravairano|IT04|Pietravairano|41.33|14.17|5|2201|3170774
pl-trzemesnia|PL77|Trzemeśnia|49.83|20.02|5|2200|756679
pl-szaflary|PL77|Szaflary|49.43|20.03|5|2200|757512
pl-stanislawow|PL78|Stanisławów|52.29|21.55|5|2200|758416
pl-sobolew|PL78|Sobolew|51.74|21.66|5|2200|758697
pl-ranizow|PL80|Raniżów|50.26|21.97|5|2200|760624
pl-golcowa|PL80|Golcowa|49.77|22.03|5|2200|771955
pl-bialobrzegi-80|PL80|Białobrzegi|50.1|22.32|5|2200|776120
pl-bialka-tatrzanska|PL77|Białka Tatrzańska|49.39|20.11|5|2200|776144
pl-zaniemysl|PL86|Zaniemyśl|52.16|17.16|5|2200|3080705
pl-stezyca|PL82|Stężyca|54.21|17.96|5|2200|3084641
pl-lipka|PL86|Lipka|53.5|17.25|5|2200|3093298
pl-bystrzyca|PL72|Bystrzyca|50.96|17.4|5|2200|3101976
it-castello-di-brianza|IT09|Castello di Brianza|45.76|9.35|5|2200|6534826
it-chieve|IT09|Chieve|45.34|9.62|5|2200|6535230
pl-wysoka-strzyzowska|PL80|Wysoka Strzyżowska|49.83|21.74|5|2199|754499
it-san-quirino|IT06|San Quirino|46.03|12.68|5|2199|3167780
it-frasso-telesino|IT04|Frasso Telesino|41.16|14.53|5|2199|3176571
it-aiello-del-friuli|IT06|Aiello del Friuli|45.87|13.36|5|2199|3183389
it-valtournenche|IT19|Valtournenche|45.88|7.62|5|2198|6534766
it-candela|IT13|Candela|41.14|15.52|5|2197|3180874
it-san-costanzo|IT10|San Costanzo|43.77|13.07|5|2196|3168458
it-clusane|IT09|Clusane|45.66|10|5|2196|3178542
it-cavriglia-monastero|IT16|Cavriglia-Monastero|43.52|11.49|5|2195|3179252
it-villa|IT09|Villa|46.2|10.13|5|2194|3164256
it-villa-raverio|IT09|Villa Raverio|45.69|9.26|5|2194|8948954
it-san-mauro-marchesato|IT03|San Mauro Marchesato|39.11|16.93|5|2192|2523418
it-sigillo|IT18|Sigillo|43.33|12.74|5|2192|3166541
it-oriolo|IT03|Oriolo|40.05|16.45|5|2192|3171950
it-alice-castello|IT12|Alice Castello|45.37|8.07|5|2192|3183278
it-longarone|IT20|Longarone|46.27|12.3|5|2191|3174598
it-bubbiano|IT09|Bubbiano|45.33|9.01|5|2190|6535145
pl-nowa-wies-leborska|PL82|Nowa Wieś Lęborska|54.56|17.73|5|2188|3090690
pl-klecza-dolna|PL77|Klecza Dolna|49.88|19.54|5|2188|3096162
it-valle-di-maddaloni|IT04|Valle di Maddaloni|41.08|14.42|5|2188|3164853
it-pescate|IT09|Pescate|45.83|9.39|5|2188|6535357
it-montecalvo-irpino|IT04|Montecalvo Irpino|41.2|15.03|5|2187|3173014
it-revello|IT12|Revello|44.65|7.39|5|2186|3169465
it-genola|IT12|Genola|44.59|7.66|5|2186|3176220
it-chiesina-uzzanese|IT16|Chiesina Uzzanese|43.84|10.72|5|2186|3178801
it-garbagnate-monastero|IT09|Garbagnate Monastero|45.77|9.3|5|2186|6534828
pl-tomice|PL77|Tomice|49.9|19.48|5|2185|3083320
pl-mielno|PL87|Mielno|54.26|16.06|5|2184|3091913
it-san-salvatore-telesino|IT04|San Salvatore Telesino|41.24|14.5|5|2184|3167752
it-boissano|IT08|Boissano|44.14|8.22|5|2184|6535082
it-sili|IT14|Silì|39.92|8.62|5|2183|2523105
pl-sieniawa|PL80|Sieniawa|50.18|22.61|5|2182|759301
it-mandatoriccio|IT03|Mandatoriccio|39.47|16.83|5|2182|2524305
pl-sawin|PL75|Sawin|51.27|23.43|4|2181|759534
it-santa-maria-nuova-05|IT05|Santa Maria Nuova|44.2|12.19|4|2181|3167527
it-saint-maurice|IT19|Saint Maurice|45.72|7.26|4|2181|8948955
it-trevignano|IT20|Trevignano|45.74|12.07|4|2179|3165206
it-torre-melissa|IT03|Torre Melissa|39.31|17.11|4|2176|2522903
it-crichi|IT03|Crichi|38.95|16.64|4|2176|2524894
pl-bujakow|PL83|Bujaków|49.85|19.19|4|2176|3102147
it-roccapalumba|IT15|Roccapalumba|37.81|13.64|4|2175|2523599
pl-hazlach|PL83|Hażlach|49.81|18.65|4|2175|3098033
it-grottole|IT02|Grottole|40.6|16.38|4|2174|3175760
it-fabrizio|IT03|Fabrizio|39.64|16.56|4|2172|8948956
it-villanova-d-albenga|IT08|Villanova d'Albenga|44.05|8.14|4|2171|3164185
it-folignano|IT10|Folignano|42.82|13.63|4|2171|3176855
it-feletto|IT12|Feletto|45.3|7.74|4|2171|3177127
it-pizzano|IT05|Pizzano|44.36|11.41|4|2170|8948957
pl-lekawica|PL83|Łękawica|49.72|19.26|4|2169|3093664
it-san-giorgio-in-bosco|IT20|San Giorgio in Bosco|45.59|11.81|4|2169|3168298
it-cortona|IT16|Cortona|43.27|11.99|4|2167|3177948
it-puia-villanova|IT06|Puia-Villanova|45.86|12.57|4|2167|3217767
it-borgio|IT08|Borgio|44.16|8.31|4|2167|6534434
it-mercatale|IT16|Mercatale|43.64|11.23|4|2167|6544024
it-badoere|IT20|Badoere|45.63|12.09|4|2165|3219043
it-borore|IT14|Borore|40.22|8.8|4|2164|3181725
it-bandito|IT12|Bandito|44.72|7.82|4|2164|8948958
it-uscio|IT08|Uscio|44.41|9.16|4|2163|3165024
it-isola-del-gran-sasso-d-italia|IT01|Isola del Gran Sasso d'Italia|42.5|13.66|4|2162|3175429
it-casei|IT09|Casei|45.01|8.93|4|2162|3179925
it-falze-di-piave|IT20|Falzè di Piave|45.87|12.18|4|2160|3177232
it-pianopoli|IT03|Pianopoli|38.95|16.39|4|2159|2523799
pl-lipinki|PL77|Lipinki|49.67|21.29|4|2157|766191
it-oliveri|IT15|Oliveri|38.13|15.06|4|2157|2523972
it-sala-05|IT05|Sala|44.16|12.38|4|2157|3215141
it-serle|IT09|Serle|45.56|10.37|4|2154|3166699
it-pratovecchio|IT16|Pratovecchio|43.79|11.72|4|2154|3169895
it-arce|IT07|Arce|41.58|13.59|4|2154|3182921
it-colloredo-di-monte-albano|IT06|Colloredo di Monte Albano|46.16|13.14|4|2154|3220030
it-pianello-vallesina|IT10|Pianello Vallesina|43.49|13.16|4|2154|6951029
it-marina-di-altidona|IT10|Marina di Altidona|43.11|13.83|4|2154|9036361
it-avegno|IT08|Avegno|44.38|9.16|4|2151|6534721
pl-gromadka|PL72|Gromadka|51.36|15.76|4|2150|3098267
it-villa-musone|IT10|Villa Musone|43.45|13.6|4|2150|8948959
pl-krzanowice|PL83|Krzanowice|50.02|18.12|4|2149|3094549
it-borgo-san-michele|IT07|Borgo San Michele|41.44|12.97|4|2149|3167974
it-torre-de-roveri|IT09|Torre de' Roveri|45.7|9.76|4|2148|6534519
it-pratola-serra|IT04|Pratola Serra|40.99|14.85|4|2146|3169907
it-orotelli|IT14|Orotelli|40.31|9.12|4|2146|3171919
it-bereguardo|IT09|Bereguardo|45.26|9.03|4|2146|3182167
it-villa-santina|IT06|Villa Santina|46.41|12.92|4|2145|3164131
pl-szczerbice|PL83|Szczerbice|50.09|18.45|4|2142|3085182
it-tissi|IT14|Tissi|40.68|8.56|4|2142|3165633
it-revere|IT09|Revere|45.05|11.13|4|2142|3169462
pl-trabki|PL78|Trąbki|51.95|21.6|4|2141|756825
it-cuglieri|IT14|Cuglieri|40.19|8.57|4|2141|3177719
it-vita|IT15|Vita|37.87|12.83|4|2139|2522718
it-bassano-bresciano|IT09|Bassano Bresciano|45.33|10.13|4|2138|3182298
it-bivio-santa-cecilia|IT04|Bivio Santa Cecilia|40.52|15|4|2138|8948960
pl-tyszowce|PL75|Tyszowce|50.62|23.7|4|2137|756438
it-gianico|IT09|Gianico|45.87|10.17|4|2137|6535196
pl-witkowice|PL77|Witkowice|49.91|19.28|4|2136|3081832
it-bedonia|IT05|Bedonia|44.5|9.63|4|2136|3182249
pl-stanislaw-dolny|PL77|Stanisław Dolny|49.9|19.65|4|2135|3085019
it-orsenigo|IT09|Orsenigo|45.78|9.18|4|2134|3171912
it-piscopio|IT03|Piscopio|38.66|16.11|4|2133|2523764
pl-osieczna|PL86|Osieczna|51.9|16.68|4|2132|3089934
pl-blaszki|PL74|Błaszki|51.65|18.43|4|2132|3103261
it-penitro|IT07|Penitro|41.27|13.69|4|2132|8948961
pl-piatek|PL74|Piątek|52.07|19.48|4|2130|3089173
it-vicoforte|IT12|Vicoforte|44.36|7.86|4|2130|6535494
pl-blazowa|PL80|Błażowa|49.89|22.1|4|2129|775866
it-sirone|IT09|Sirone|45.77|9.32|4|2129|6535703
pl-starozreby|PL78|Staroźreby|52.63|19.99|4|2128|3084807
it-strada-in-chianti|IT16|Strada in Chianti|43.66|11.3|4|2128|3166118
it-villarbasse|IT12|Villarbasse|45.05|7.47|4|2128|6535826
pl-zerkow|PL86|Żerków|52.07|17.56|4|2127|3080275
pl-rogowo|PL73|Rogowo|52.72|17.65|4|2127|3087097
pl-lelow|PL83|Lelów|50.68|19.63|4|2127|3093636
pl-dukla|PL80|Dukla|49.56|21.68|4|2126|772857
it-zoagli|IT08|Zoagli|44.34|9.27|4|2126|3163859
it-veggiano|IT20|Veggiano|45.45|11.71|4|2126|3164647
it-livraga|IT09|Livraga|45.19|9.55|4|2126|6535712
pl-swiatniki-gorne|PL77|Świątniki Górne|49.93|19.95|4|2125|3084107
it-castelletto|IT05|Castelletto|44.44|11.06|4|2125|8199410
it-primaluna|IT09|Primaluna|45.98|9.44|4|2124|6535702
pl-lachowice|PL77|Lachowice|49.72|19.47|4|2121|3094045
it-montalcino|IT16|Montalcino|43.05|11.49|4|2121|3173096
pl-zagornik|PL77|Zagórnik|49.84|19.38|4|2119|3080931
it-suvereto|IT16|Suvereto|43.08|10.68|4|2117|3166009
it-campione|IT09|Campione|45.97|8.97|4|2117|3181006
it-rivara|IT12|Rivara|45.33|7.65|4|2115|3169255
it-marina-di-grosseto|IT16|Marina di Grosseto|42.72|10.98|4|2115|3173932
it-zoccorino-vergo|IT09|Zoccorino-Vergo|45.7|9.25|4|2115|8948962
pl-rejowiec|PL75|Rejowiec|51.09|23.28|4|2114|760518
it-pedagaggi|IT15|Pedagaggi|37.19|14.94|4|2114|2523852
it-calalzo-di-cadore|IT20|Calalzo di Cadore|46.45|12.38|4|2113|3181248
it-borgo-vercelli|IT12|Borgo Vercelli|45.36|8.46|4|2113|3181744
it-pedalino|IT15|Pedalino|37.02|14.58|4|2113|8948963
pl-zalewo|PL85|Zalewo|53.85|19.61|4|2112|3080757
pl-piersciec|PL83|Pierściec|49.83|18.81|4|2111|3089093
pl-koczala|PL82|Koczała|53.9|17.07|4|2111|3095874
pl-slubice-78|PL78|Słubice|52.37|19.94|4|2110|3085494
it-possagno|IT20|Possagno|45.85|11.88|4|2110|3170050
it-nurri|IT14|Nurri|39.71|9.23|4|2109|2523984
it-donnas|IT19|Donnas|45.6|7.77|4|2109|6535071
it-dragoni|IT04|Dragoni|41.28|14.3|4|2108|3177480
it-anitrella-chiaiamari|IT07|Anitrella-Chiaiamari|41.64|13.55|4|2108|3183057
it-angolo-terme|IT09|Angolo Terme|45.89|10.15|4|2106|3183065
it-alpo|IT20|Alpo|45.38|10.92|4|2106|8948964
it-fara-novarese|IT12|Fara Novarese|45.55|8.46|4|2105|3177204
it-sant-angelo-dei-lombardi|IT04|Sant'Angelo dei Lombardi|40.93|15.18|4|2104|3167450
it-marina-di-campo|IT16|Marina di Campo|42.74|10.23|4|2104|3173936
it-bagolino|IT09|Bagolino|45.83|10.46|4|2104|3182490
it-teggiano-macchiaroli|IT04|Teggiano-Macchiaroli|40.38|15.54|4|2103|3165851
it-sforzacosta|IT10|Sforzacosta|43.26|13.42|4|2102|3166570
it-cantalupa|IT12|Cantalupa|44.95|7.33|4|2102|6535265
it-banzano|IT04|Banzano|40.84|14.8|4|2102|8948965
pl-stryszow|PL77|Stryszów|49.83|19.62|4|2101|3084457
pl-ochotnica-dolna|PL77|Ochotnica Dolna|49.53|20.34|4|2100|763440
pl-mirzec|PL84|Mirzec|51.13|21.06|4|2100|764659
pl-jasienica-rosielna|PL80|Jasienica Rosielna|49.75|21.94|4|2100|770346
pl-adamow|PL75|Adamów|51.74|22.26|4|2100|776788
it-alimena|IT15|Alimena|37.69|14.11|4|2100|2525741
pl-zorawina|PL72|Żórawina|50.98|17.04|4|2100|3080007
pl-wola-krzysztoporska|PL74|Wola Krzysztoporska|51.34|19.58|4|2100|3081560
pl-walce|PL79|Walce|50.37|18|4|2100|3082705
pl-stare-kurowo|PL76|Stare Kurowo|52.86|15.68|4|2100|3084876
pl-naprawa|PL77|Naprawa|49.65|19.88|4|2100|3091135
pl-lanckorona|PL77|Lanckorona|49.84|19.72|4|2100|3093935
pl-janowice-wielkie|PL72|Janowice Wielkie|50.88|15.92|4|2100|3097599
pl-duszniki|PL86|Duszniki|52.45|16.41|4|2100|3099993
pl-czernica|PL83|Czernica|50.08|18.4|4|2100|3101019
pl-bojano|PL82|Bojano|54.47|18.38|4|2100|3103015
it-buti|IT16|Buti|43.73|10.58|4|2100|3181351
pl-radwanice-72|PL72|Radwanice|51.57|15.95|4|2100|7534656
it-montecassiano|IT10|Montecassiano|43.37|13.44|4|2099|3173006
it-gioia-dei-marsi|IT01|Gioia dei Marsi|41.96|13.69|4|2099|3176091
it-camalo|IT20|Camalò|45.75|12.17|4|2099|3181120
pl-narol|PL80|Narol|50.35|23.33|4|2098|764117
it-palazzo-adriano|IT15|Palazzo Adriano|37.68|13.38|4|2098|2523925
it-mercato-saraceno|IT05|Mercato Saraceno|43.96|12.2|4|2098|3173559
it-valle-di-casies|IT17|Valle di Casies|46.77|12.18|4|2098|6534794
it-millepini|IT09|Millepini|45.47|9.34|4|2098|8948966
it-san-costantino-calabro|IT03|San Costantino Calabro|38.63|16.08|4|2097|2523504
it-basiliano-vissandone|IT06|Basiliano-Vissandone|46.02|13.09|4|2096|3220008
it-meano|IT17|Meano|46.12|11.12|4|2096|9036362
pl-kobierzyce|PL72|Kobierzyce|50.97|16.94|4|2095|3095961
it-moggio-udinese|IT06|Moggio Udinese|46.41|13.2|4|2095|3173318
it-cartura|IT20|Cartura|45.27|11.86|4|2094|6535018
pl-przeginia|PL77|Przeginia|50.24|19.69|4|2093|3087975
pl-lesna-83|PL83|Leśna|49.67|19.13|4|2093|3093592
it-calerno|IT05|Calerno|44.75|10.49|4|2093|6697218
it-silanus|IT14|Silanus|40.29|8.89|4|2092|3166535
it-nobile-monguzzo|IT09|Nobile-Monguzzo|45.78|9.23|4|2092|6534477
pl-drogomysl|PL83|Drogomyśl|49.87|18.76|4|2091|3100116
it-santo-stefano-carraie|IT05|Santo Stefano-Carraie|44.32|12.19|4|2091|3215380
pl-kosow-lacki|PL78|Kosów Lacki|52.6|22.15|4|2090|768002
it-camastra|IT15|Camastra|37.25|13.79|4|2090|2525441
pl-filipowice|PL77|Filipowice|50.16|19.57|4|2090|3099679
it-galeata|IT05|Galeata|44|11.91|4|2090|3176400
it-zandobbio|IT09|Zandobbio|45.69|9.86|4|2089|3163917
it-tagliaferro|IT12|Tagliaferro|44.98|7.66|4|2089|8948967
it-mulino|IT05|Mulino|44.49|11.05|4|2089|8948968
pl-gorzyczki|PL83|Gorzyczki|49.95|18.4|4|2088|3098699
it-robecco-d-oglio|IT09|Robecco d'Oglio|45.26|10.08|4|2087|3169210
it-praiano|IT04|Praiano|40.61|14.52|4|2087|3169956
it-colletorto|IT11|Colletorto|41.66|14.97|4|2087|3178335
it-villa-potenza|IT10|Villa Potenza|43.32|13.43|4|2086|3164162
it-cenaia|IT16|Cenaia|43.61|10.54|4|2086|3179180
it-perfugas|IT14|Perfugas|40.83|8.88|4|2085|3171216
it-compiobbi|IT16|Compiobbi|43.78|11.36|4|2085|3178223
pl-nowogrod|PL81|Nowogród|53.23|21.88|4|2084|763600
pl-rzaska|PL77|Rząska|50.1|19.85|4|2082|3086480
it-lucino-rodano|IT09|Lucino-Rodano|45.48|9.35|4|2082|3169098
it-moncalvo|IT12|Moncalvo|45.05|8.26|4|2082|3173179
it-cenate-sopra|IT09|Cenate Sopra|45.71|9.82|4|2082|6534494
it-citta-giardino|IT15|Città Giardino|37.1|15.21|4|2082|8948969
pl-ustronie-morskie|PL87|Ustronie Morskie|54.22|15.76|4|2081|3082745
pl-myslachowice|PL77|Myślachowice|50.19|19.48|4|2081|3091265
it-canale-monterano|IT07|Canale Monterano|42.14|12.1|4|2080|3180894
it-binetto|IT13|Binetto|41.02|16.71|4|2080|6535309
pl-raszkow|PL86|Raszków|51.72|17.73|4|2079|3087333
it-valle-mosso|IT12|Valle Mosso|45.63|8.15|4|2079|3164842
pl-straszydle|PL80|Straszydle|49.9|21.98|4|2077|758091
it-castel-sant-elia|IT07|Castel Sant'Elia|42.25|12.37|4|2077|3179473
it-plati|IT03|Platì|38.22|16.05|4|2076|2523749
pl-gorzyce-wielkie|PL86|Gorzyce Wielkie|51.64|17.73|4|2076|3098702
it-preturo|IT01|Preturo|42.38|13.3|4|2076|3169829
it-piano-maglio-blandino|IT15|Piano Maglio-Blandino|38.06|13.31|4|2076|8948970
it-villapiana-lido|IT03|Villapiana Lido|39.81|16.49|4|2076|9036363
pl-drohiczyn|PL81|Drohiczyn|52.4|22.66|4|2075|772959
it-serre|IT04|Serre|40.58|15.19|4|2075|3166633
it-magliano-sabina|IT07|Magliano Sabina|42.37|12.49|4|2075|3174256
it-simaxis|IT14|Simaxis|39.93|8.69|4|2074|2523099
it-borgagne|IT13|Borgagne|40.24|18.38|4|2073|3181853
it-san-vero-milis|IT14|San Vero Milis|40.01|8.6|4|2072|3167212
it-lozzo-atestino|IT20|Lozzo Atestino|45.29|11.6|4|2072|3174539
it-ilbono|IT14|Ilbono|39.89|9.55|4|2071|2524530
it-bodio|IT09|Bodio|45.79|8.75|4|2070|8948971
pl-lipusz|PL82|Lipusz|54.1|17.78|4|2069|3093237
it-villanova-05a|IT05|Villanova|44.45|12.05|4|2069|3164192
it-san-giorgio-a-liri|IT07|San Giorgio a Liri|41.41|13.76|4|2069|3168308
it-crugnola|IT09|Crugnola|45.73|8.75|4|2069|3177743
it-cervignano-d-adda|IT09|Cervignano d'Adda|45.37|9.42|4|2069|6535366
it-altare|IT08|Altare|44.34|8.33|4|2068|3183174
it-pinasca-dubbione|IT12|Pinasca-Dubbione|44.94|7.23|4|2068|6534308
pl-stepnica|PL87|Stepnica|53.65|14.63|4|2067|3084660
it-valle-lomellina|IT09|Valle Lomellina|45.15|8.67|4|2067|3164850
it-sassano|IT04|Sassano|40.34|15.57|4|2067|3167097
it-capo-di-ponte|IT09|Capo di Ponte|46.03|10.34|4|2067|3180688
it-aicurzio|IT09|Aicurzio|45.64|9.41|4|2067|6535142
it-castelfranco-di-sopra|IT16|Castelfranco di Sopra|43.62|11.56|4|2066|3179688
it-brennero|IT17|Brennero|46.94|11.44|4|2066|6534776
it-canneto|IT15|Canneto|38.5|14.96|4|2065|2525397
it-san-bassano|IT09|San Bassano|45.24|9.81|4|2065|3168558
it-lomello|IT09|Lomello|45.12|8.8|4|2065|3174611
it-bergantino|IT20|Bergantino|45.06|11.25|4|2065|3182162
pl-wilcza|PL83|Wilcza|50.19|18.6|4|2063|3082016
it-latronico|IT02|Latronico|40.09|16.01|4|2063|3175045
it-arino|IT20|Arino|45.44|12.05|4|2063|8948972
it-sant-angelo-in-villa-giglio|IT07|Sant'Angelo in Villa-Giglio|41.66|13.43|4|2063|8948973
it-orcenico-inferiore|IT06|Orcenico Inferiore|45.95|12.76|4|2062|3171981
it-gambassi-terme|IT16|Gambassi Terme|43.54|10.95|4|2061|3176339
pl-garbow|PL75|Garbów|51.36|22.33|4|2060|772366
it-sant-agata-martesana|IT09|Sant'Agata Martesana|45.52|9.38|4|2060|8948974
it-santa-monica-cella|IT05|Santa Monica-Cella|43.96|12.69|4|2060|8948975
pl-trzebunia|PL77|Trzebunia|49.79|19.85|4|2059|3083087
it-rivarolo-mantovano|IT09|Rivarolo Mantovano|45.07|10.44|4|2059|3169250
it-gardone-riviera|IT09|Gardone Riviera|45.62|10.57|4|2059|3176312
it-galati-mamertino|IT15|Galati Mamertino|38.03|14.77|4|2058|2524679
it-campello-sul-clitunno|IT18|Campello sul Clitunno|42.83|12.77|4|2058|3181031
it-cicagna|IT08|Cicagna|44.41|9.24|4|2057|3178727
it-san-piero-patti|IT15|San Piero Patti|38.05|14.97|4|2056|2523397
it-gallo|IT10|Gallo|43.79|12.71|4|2056|8948976
it-san-giacomo-18|IT18|San Giacomo|42.79|12.75|4|2055|3168336
it-bottrighe|IT20|Bottrighe|45.03|12.08|4|2055|3181658
it-borgo-san-giovanni|IT09|Borgo San Giovanni|45.28|9.43|4|2055|6535708
pl-izdebnik|PL77|Izdebnik|49.87|19.77|4|2054|3097833
it-san-cassiano|IT13|San Cassiano|40.06|18.33|4|2053|3168497
it-mantignana|IT18|Mantignana|43.16|12.29|4|2053|3174053
it-oliveto-citra|IT04|Oliveto Citra|40.69|15.23|4|2051|3172051
it-caino|IT09|Caino|45.61|10.31|4|2051|6535189
it-porto-cervo|IT14|Porto Cervo|41.14|9.53|4|2050|6544029
it-pomaretto|IT12|Pomaretto|45.15|8.05|4|2050|8948977
it-villa-san-giuseppe|IT10|Villa San Giuseppe|42.87|13.74|4|2050|8948978
it-capoliveri|IT16|Capoliveri|42.75|10.38|4|2049|3180676
it-cade-gaida|IT05|Cadè-Gaida|44.74|10.52|4|2049|3181316
it-villa-lagarina|IT17|Villa Lagarina|45.92|11.03|4|2048|3164223
it-corbara|IT04|Corbara|40.72|14.59|4|2045|3178129
it-borgo-sabotino-foce-verde|IT07|Borgo Sabotino-Foce Verde|41.42|12.83|4|2045|3181759
pl-truskolasy|PL83|Truskolasy|50.87|18.83|4|2044|3083201
it-treponti|IT20|Treponti|45.37|11.71|4|2044|3165235
it-torpe|IT14|Torpè|40.63|9.68|4|2044|3165492
pl-sepopol|PL85|Sępopol|54.27|21.01|4|2043|759482
pl-warlubie|PL73|Warlubie|53.59|18.63|4|2043|3082611
it-muscoline|IT09|Muscoline|45.56|10.46|4|2043|6534738
it-perdasdefogu|IT14|Perdasdefogu|39.68|9.44|4|2042|2523833
pl-jablonna-75|PL75|Jabłonna|51.09|22.59|4|2041|770711
it-altomonte|IT03|Altomonte|39.7|16.13|4|2041|2525728
it-contrada|IT04|Contrada|40.87|14.78|4|2041|3178164
it-casacalenda|IT11|Casacalenda|41.74|14.85|4|2041|3180336
it-borgolavezzaro|IT12|Borgolavezzaro|45.32|8.7|4|2041|3181794
it-isola-d-asti|IT12|Isola d'Asti|44.83|8.18|4|2041|6534388
it-ventimiglia-di-sicilia|IT15|Ventimiglia di Sicilia|37.92|13.57|4|2039|2522787
it-tonara|IT14|Tonara|40.02|9.17|4|2038|3165565
it-san-bartolomeo-in-bosco|IT05|San Bartolomeo In Bosco|44.73|11.64|4|2038|3168561
it-villar-focchiardo|IT12|Villar Focchiardo|45.11|7.24|4|2037|3164154
it-lesa|IT12|Lesa|45.82|8.56|4|2037|3174847
it-geromina|IT09|Geromina|45.54|9.58|4|2036|8948979
it-montorio-romano|IT07|Montorio Romano|42.14|12.8|4|2035|3172643
it-lusia|IT20|Lusia|45.1|11.67|4|2035|3174427
it-cetara|IT04|Cetara|40.65|14.7|4|2034|3178937
it-riola-sardo|IT14|Riola Sardo|39.99|8.54|4|2033|2523613
it-carimate|IT09|Carimate|45.71|9.11|4|2033|3180510
it-arizzano|IT12|Arizzano|45.96|8.58|4|2033|6535379
it-lasa|IT17|Lasa|46.62|10.7|4|2032|3175096
pl-osiek-84|PL84|Osiek|50.52|21.44|4|2031|763011
pl-granowo|PL86|Granowo|52.22|16.53|4|2031|3098394
it-incisa-scapaccino|IT12|Incisa Scapaccino|44.81|8.38|4|2031|6534387
it-roreto|IT12|Roreto|44.67|7.83|4|2031|8948980
pl-dolice|PL87|Dolice|53.19|15.2|4|2028|3100247
it-cirimido|IT09|Cirimido|45.7|9.01|4|2028|3178647
it-sibari|IT03|Sibari|39.75|16.46|4|2027|2523123
it-siurgus-donigala|IT14|Siurgus Donigala|39.6|9.19|4|2027|2592658
it-bastardo|IT18|Bastardo|42.87|12.56|4|2027|7910910
it-trinita-d-agultu-e-vignola|IT14|Trinità d'Agultu e Vignola|40.98|8.92|4|2026|3165167
it-ponte-ronca|IT05|Ponte Ronca|44.5|11.19|4|2026|3170226
it-odolo|IT09|Odolo|45.65|10.38|4|2026|3172115
it-casaloldo|IT09|Casaloldo|45.25|10.48|4|2026|3180170
it-san-marco-dei-cavoti|IT04|San Marco dei Cavoti|41.31|14.88|4|2025|3168077
it-posada|IT14|Posada|40.63|9.72|4|2025|3170060
it-campo-tures|IT17|Campo Tures|46.91|11.96|4|2025|3180908
it-baunei|IT14|Baunei|40.03|9.66|4|2025|3182265
it-amodio-massariola|IT04|Amodio-Massariola|40.89|14.09|4|2024|8948981
it-salvatronda|IT20|Salvatronda|45.67|11.98|4|2023|3168606
it-corteolona|IT09|Corteolona|45.16|9.37|4|2023|3177972
it-besate|IT09|Besate|45.31|8.97|4|2022|3182115
it-transacqua|IT17|Transacqua|46.17|11.83|4|2021|3165321
it-stazzano|IT12|Stazzano|44.73|8.87|4|2021|3166182
pl-dlugosiodlo|PL78|Długosiodło|52.76|21.59|4|2020|773217
it-trivolzio|IT09|Trivolzio|45.26|9.04|4|2020|6535222
it-faella|IT16|Faella|43.63|11.52|4|2019|8948982
it-castelnuovo-don-bosco|IT12|Castelnuovo Don Bosco|45.04|7.96|4|2018|3179518
it-arcidosso|IT16|Arcidosso|42.87|11.54|4|2018|3182912
pl-ochaby|PL83|Ochaby|49.84|18.77|4|2016|3090360
pl-brzeziny-84|PL84|Brzeziny|50.77|20.57|4|2015|775155
pl-pogorzela|PL86|Pogorzela|51.82|17.23|4|2015|3088548
pl-sulikow|PL72|Sulików|51.08|15.07|4|2014|3084224
it-bosco-mesola|IT05|Bosco Mesola|44.88|12.23|4|2014|3181694
it-spezzano-piccolo|IT03|Spezzano Piccolo|39.29|16.34|4|2013|2523022
it-novi-velia|IT04|Novi Velia|40.22|15.29|4|2013|3172169
it-buonabitacolo|IT04|Buonabitacolo|40.27|15.62|4|2013|3181411
pl-szadek|PL74|Szadek|51.69|18.98|4|2012|3083904
it-melpignano|IT13|Melpignano|40.16|18.29|4|2012|3173602
it-lezzeno|IT09|Lezzeno|45.94|9.18|4|2012|3174776
it-bodio-lomnago|IT09|Bodio Lomnago|45.79|8.75|4|2012|6534439
it-vespolate|IT12|Vespolate|45.35|8.67|4|2011|3164488
it-san-tommaso-tre-archi|IT10|San Tommaso Tre Archi|43.23|13.78|4|2011|8948983
pl-slawoborze|PL87|Sławoborze|53.89|15.71|4|2009|3085609
it-san-vito-chietino|IT01|San Vito Chietino|42.29|14.44|4|2009|3167185
it-santadi|IT14|Santadi|39.09|8.71|4|2008|2523361
it-fontanarosa|IT04|Fontanarosa|41.02|15.02|4|2008|3176818
it-crespiatica|IT09|Crespiatica|45.35|9.58|4|2008|3177826
it-ficarolo|IT20|Ficarolo|44.95|11.44|4|2007|3177032
it-polaveno|IT09|Polaveno|45.66|10.12|4|2007|6535201
it-montorso-vicentino|IT20|Montorso Vicentino|45.49|11.36|4|2006|3172638
it-golfo-aranci|IT14|Golfo Aranci|40.98|9.63|4|2006|3176009
it-malegno|IT09|Malegno|45.95|10.27|4|2006|6534550
pl-rozborz|PL80|Rozbórz|50.06|22.55|4|2005|760237
pl-krzyzanowice|PL83|Krzyżanowice|49.98|18.27|4|2005|3094400
it-camparada|IT09|Camparada|45.65|9.32|4|2005|3181040
it-gesualdo|IT04|Gesualdo|41.01|15.07|4|2004|3176178
it-cagno|IT09|Cagno|45.81|8.92|4|2004|6535749
it-pomarolo|IT17|Pomarolo|45.93|11.04|4|2004|6535803
pl-dabie|PL86|Dąbie|52.09|18.82|4|2003|3100880
it-santa-vittoria|IT05|Santa Vittoria|44.85|10.63|4|2003|3167353
it-san-filippo-del-mela|IT15|San Filippo del Mela|38.17|15.27|4|2002|2523494
it-cortale|IT03|Cortale|38.84|16.41|4|2002|2524915
pl-nieszawa|PL73|Nieszawa|52.83|18.9|4|2002|3090907
pl-insko|PL87|Ińsko|53.44|15.55|4|2002|3097871
it-paderno-del-grappa|IT20|Paderno del Grappa|45.83|11.86|4|2002|6534760
it-vado|IT05|Vado|44.32|11.26|4|2001|3164991
it-marola|IT20|Marola|45.54|11.63|4|2001|3173883
it-castel-san-lorenzo|IT04|Castel San Lorenzo|40.42|15.23|4|2001|3179484
it-centinarola|IT10|Centinarola|43.83|12.99|4|2001|8688380
pl-wohyn|PL75|Wohyń|51.76|22.79|4|2000|755438
pl-tylicz|PL77|Tylicz|49.4|21.02|4|2000|756481
pl-swietajno|PL85|Świętajno|53.57|21.22|4|2000|757610
pl-strzegowo|PL78|Strzegowo|52.89|20.29|4|2000|757993
pl-przybyszowka|PL80|Przybyszówka|50.05|21.93|4|2000|761085
pl-otrebusy|PL78|Otrębusy|52.13|20.76|4|2000|762792
pl-odrzywol|PL78|Odrzywół|51.52|20.56|4|2000|763399
pl-nurzec-stacja|PL81|Nurzec-Stacja|52.46|23.09|4|2000|763510
pl-nowe-miasto|PL78|Nowe Miasto|52.66|20.63|4|2000|763661
pl-mietne|PL78|Miętne|51.92|21.57|4|2000|764791
pl-miejsce-piastowe|PL80|Miejsce Piastowe|49.63|21.79|4|2000|764860
pl-maciejowice|PL78|Maciejowice|51.69|21.55|4|2000|765600
pl-klimontow|PL84|Klimontów|50.66|21.46|4|2000|769059
pl-jasienica-78|PL78|Jasienica|52.41|21.41|4|2000|770348
pl-husow|PL80|Husów|49.98|22.29|4|2000|770911
pl-debowiec|PL80|Dębowiec|49.68|21.46|4|2000|773320
pl-blizyn|PL84|Bliżyn|51.11|20.76|4|2000|775836
pl-wilkow|PL72|Wilków|51.09|15.93|4|2000|3081947
pl-wierzchlas|PL74|Wierzchlas|51.2|18.67|4|2000|3082130
pl-swieta-katarzyna|PL72|Święta Katarzyna|51.03|17.11|4|2000|3084005
pl-studzionka|PL83|Studzionka|49.96|18.77|4|2000|3084324
pl-sanniki|PL78|Sanniki|52.33|19.87|4|2000|3086288
pl-sadki|PL73|Sadki|53.16|17.45|4|2000|3086377
pl-ryczywol|PL86|Ryczywół|52.81|16.83|4|2000|3086533
pl-milkowice|PL72|Miłkowice|51.26|16.07|4|2000|3091780
pl-lubowidz|PL78|Lubowidz|53.12|19.85|4|2000|3092828
pl-koleczkowo|PL82|Koleczkowo|54.49|18.34|4|2000|3095819
pl-kobyla-gora|PL86|Kobyla Góra|51.38|17.84|4|2000|3095951
pl-kleszczow|PL74|Kleszczów|51.22|19.3|4|2000|3096123
pl-goluchow|PL86|Gołuchów|51.85|17.93|4|2000|3098923
pl-gniechowice|PL72|Gniechowice|50.99|16.83|4|2000|3099129
it-san-mango-piemonte|IT04|San Mango Piemonte|40.7|14.84|4|2000|3168097
it-san-floriano|IT20|San Floriano|45.52|10.91|4|2000|3168379
pl-wilczyce|PL72|Wilczyce|51.13|17.15|4|2000|7535972
pl-pilica|PL83|Pilica|50.47|19.66|4|1999|3089010
it-paruzzaro|IT12|Paruzzaro|45.75|8.51|4|1999|3171439
it-cerreto-sannita|IT04|Cerreto Sannita|41.28|14.56|4|1998|3179033
pl-radocza|PL77|Radocza|49.92|19.47|4|1997|3087520
it-marcellina-03|IT03|Marcellina|39.77|15.82|4|1997|8948985
it-bertiolo|IT06|Bertiolo|45.94|13.06|4|1996|3182132
it-fornase|IT20|Fornase|45.48|12.16|4|1996|8948986
it-cerami|IT15|Cerami|37.81|14.51|4|1995|2525031
it-orio-litta|IT09|Orio Litta|45.16|9.55|4|1995|3171951
it-castiglione-in-teverina|IT07|Castiglione in Teverina|42.65|12.2|4|1995|3179410
it-prosecco-contovello|IT06|Prosecco-Contovello|45.71|13.73|4|1994|3169796
it-mairano-09|IT09|Mairano|45.45|10.08|4|1992|3174209
it-consandolo|IT05|Consandolo|44.66|11.78|4|1992|3178183
it-balsorano-nuovo|IT01|Balsorano Nuovo|41.81|13.56|4|1992|3182442
it-nocera-scalo|IT03|Nocera Scalo|39.02|16.12|4|1992|8948987
it-occhiobello|IT20|Occhiobello|44.92|11.58|4|1991|3172128
it-bagnolo-san-vito|IT09|Bagnolo San Vito|45.09|10.88|4|1991|3182498
it-tonengo-casale|IT12|Tonengo-Casale|45.29|7.94|4|1991|8948988
it-onigo|IT20|Onigo|45.86|11.99|4|1991|8948989
it-mairano|IT09|Mairano|45.31|9.36|4|1991|8948990
it-sferracavallo-18|IT18|Sferracavallo|42.73|12.1|4|1990|8948991
it-classe|IT05|Classe|44.38|12.24|4|1989|3178555
it-villa-ceccolini|IT10|Villa Ceccolini|43.86|12.84|4|1989|8948992
it-meri|IT15|Merì|38.17|15.25|4|1988|2524175
it-vigarano-pieve|IT05|Vigarano Pieve|44.86|11.51|4|1988|3164382
pl-sadlinki|PL82|Sadlinki|53.67|18.87|4|1987|3086371
it-poli|IT07|Poli|41.89|12.89|4|1987|3170387
it-valdengo|IT12|Valdengo|45.57|8.14|4|1986|6535342
it-miane|IT20|Miane|45.94|12.09|4|1985|3173474
it-vigano|IT09|Viganò|45.72|9.32|4|1985|6535706
pl-ostrorog|PL86|Ostroróg|52.63|16.45|4|1984|3089767
it-selvino|IT09|Selvino|45.79|9.75|4|1984|3166763
it-quinto-vicentino|IT20|Quinto Vicentino|45.58|11.63|4|1984|3169661
it-cropani-marina|IT03|Cropani Marina|38.92|16.81|4|1984|8714325
it-firmo|IT03|Firmo|39.72|16.16|4|1982|2524749
it-vitorchiano|IT07|Vitorchiano|42.47|12.17|4|1982|3164029
it-scerne|IT01|Scerne|42.65|14.04|4|1982|3166944
it-baselice|IT04|Baselice|41.39|14.97|4|1982|3182311
it-villaggio-del-pino-le-ginestre|IT15|Villaggio del Pino-Le Ginestre|37.58|15|4|1980|8948994
it-vignole-borbera|IT12|Vignole Borbera|44.71|8.89|4|1979|6535063
pl-podleze|PL77|Podłęże|50.01|20.17|4|1978|761812
pl-stegna|PL82|Stegna|54.33|19.11|4|1978|3084673
it-cerro-veronese|IT20|Cerro Veronese|45.57|11.04|4|1978|6534654
pl-slemien|PL83|Ślemień|49.72|19.37|4|1977|3085584
it-bene-vagienna|IT12|Bene Vagienna|44.54|7.83|4|1977|3182181
it-san-cipriano-s-barbara-centinale|IT16|San Cipriano-S.Barbara-Centinale|43.57|11.48|4|1977|8948995
it-follina|IT20|Follina|45.95|12.12|4|1975|3176852
it-alcara-li-fusi|IT15|Alcara Li Fusi|38.02|14.7|4|1974|2525752
it-formignana|IT05|Formignana|44.84|11.86|4|1974|3176731
it-serra-de-conti|IT10|Serra de' Conti|43.54|13.04|4|1973|3166678
it-montagna-in-valtellina|IT09|Montagna in Valtellina|46.18|9.9|4|1973|6535134
it-sinopoli|IT03|Sinopoli|38.26|15.88|4|1972|2523086
pl-kowale|PL82|Kowale|54.31|18.56|4|1972|3094976
it-rignano-garganico|IT13|Rignano Garganico|41.68|15.59|4|1972|3169394
it-izano|IT09|Izano|45.36|9.75|4|1972|3175382
it-guardavalle|IT03|Guardavalle|38.51|16.51|4|1971|2524557
pl-miedzylesie-76|PL76|Międzylesie|52.14|15.38|4|1971|3091974
it-tavernola-bergamasca|IT09|Tavernola Bergamasca|45.71|10.04|4|1971|3165874
it-momo|IT12|Momo|45.57|8.55|4|1971|3173196
it-brusnengo|IT12|Brusnengo|45.59|8.25|4|1971|3181468
it-piana-san-raffaele|IT12|Piana San Raffaele|45.15|7.85|4|1971|8948996
pl-kamieniec-wroclawski|PL72|Kamieniec Wrocławski|51.07|17.18|4|1970|3096796
it-vitulano|IT04|Vitulano|41.17|14.65|4|1970|3164025
it-san-michele-tiorre|IT05|San Michele Tiorre|44.69|10.26|4|1970|8948997
it-piano-di-conca|IT16|Piano di Conca|43.89|10.29|4|1970|8948998
it-povoletto|IT06|Povoletto|46.12|13.29|4|1969|3170016
it-montelera|IT12|Montelera|45.15|7.44|4|1969|8948999
it-casco|IT09|Casco|45.71|9.82|4|1969|8949000
it-gello|IT16|Gello|43.75|10.42|4|1969|8949001
it-rovagnate|IT09|Rovagnate|45.74|9.37|4|1968|3168876
it-marcellinara|IT03|Marcellinara|38.93|16.49|4|1967|2524282
pl-grabow-nad-prosna|PL86|Grabów nad Prosną|51.51|18.12|4|1967|3098470
pl-banie|PL87|Banie|53.1|14.66|4|1967|3103884
it-drubiaglio-grangia|IT12|Drubiaglio-Grangia|45.1|7.42|4|1966|8949002
pl-sokolniki|PL80|Sokolniki|50.64|21.81|4|1965|758646
it-monte-romano|IT07|Monte Romano|42.27|11.9|4|1965|3172778
it-cassine|IT12|Cassine|44.75|8.53|4|1963|3179784
it-saonara|IT20|Saonara|45.37|11.98|4|1963|6534223
it-castelveccana|IT09|Castelveccana|45.95|8.67|4|1963|6534442
it-benetutti|IT14|Benetutti|40.46|9.17|4|1962|3182183
it-francolino|IT05|Francolino|44.9|11.66|4|1961|3176597
it-carbonara-di-nola|IT04|Carbonara di Nola|40.87|14.58|4|1960|6535636
it-stazione-16|IT16|Stazione|43.91|11.01|4|1960|8949003
it-marradi|IT16|Marradi|44.07|11.61|4|1959|3173875
it-casalmoro|IT09|Casalmoro|45.26|10.41|4|1959|3180174
it-vigolzone|IT05|Vigolzone|44.91|9.67|4|1958|3164322
it-colle-campano-scrima|IT07|Colle Campano-Scrima|41.62|13.46|4|1958|8949004
it-robilante|IT12|Robilante|44.29|7.51|4|1957|3169206
pl-kaszow|PL77|Kaszów|50.04|19.72|4|1956|3096494
it-solza|IT09|Solza|45.68|9.49|4|1955|6535786
it-cerbara|IT18|Cerbara|43.5|12.21|4|1955|8533092
pl-goniadz|PL81|Goniądz|53.49|22.74|4|1954|771893
it-pastrengo|IT20|Pastrengo|45.5|10.8|4|1954|3171399
it-introbio|IT09|Introbio|45.97|9.45|4|1954|3175499
it-barbisano|IT20|Barbisano|45.88|12.19|4|1954|8949005
it-campana|IT03|Campana|39.41|16.82|4|1953|2525430
it-san-polo-dei-cavalieri|IT07|San Polo dei Cavalieri|42.01|12.84|4|1953|3167801
it-sirtori|IT09|Sirtori|45.74|9.33|4|1953|6535360
it-preara-moraro-leva-nord|IT20|Preara-Moraro-Levà Nord|45.68|11.54|4|1953|9036364
pl-libertow|PL77|Libertów|49.97|19.89|4|1952|3093458
it-malavicina|IT09|Malavicina|45.3|10.79|4|1952|8949006
it-colli-di-enea|IT07|Colli di Enea|41.66|12.49|4|1952|8949007
it-alseno|IT05|Alseno|44.9|9.96|4|1951|3183184
it-pagazzano|IT09|Pagazzano|45.53|9.67|4|1951|6535780
pl-glowczyce|PL82|Główczyce|54.62|17.37|4|1950|3099192
it-travaco-siccomario|IT09|Travacò Siccomario|45.15|9.16|4|1949|6534601
it-tusa|IT15|Tusa|37.98|14.24|4|1948|2522839
it-codiverno|IT20|Codiverno|45.48|11.95|4|1948|9036366
it-stienta|IT20|Stienta|44.94|11.54|4|1947|3166144
it-fonzaso|IT20|Fonzaso|46.02|11.8|4|1947|3176778
it-corneno-galliano-carella-mariaga|IT09|Corneno-Galliano-Carella Mariaga|45.82|9.27|4|1946|3180532
it-furnari|IT15|Furnari|38.1|15.12|4|1946|6535321
pl-sochocin|PL78|Sochocin|52.69|20.47|4|1945|758681
it-zollino|IT13|Zollino|40.21|18.25|4|1945|3163849
it-corbola|IT20|Corbola|45|12.09|4|1945|3178121
it-borello|IT05|Borello|44.06|12.18|4|1945|3181856
pl-kochanowice|PL83|Kochanowice|50.71|18.75|4|1944|3095910
pl-orzech|PL83|Orzech|50.43|18.92|4|1942|3089976
pl-miechow-charsznica|PL77|Miechów Charsznica|50.4|19.95|4|1942|3092024
it-marlengo|IT17|Marlengo|46.65|11.15|4|1942|3173903
it-cervino|IT04|Cervino|41.04|14.42|4|1942|3178988
pl-subkowy|PL82|Subkowy|54|18.77|4|1941|3084312
it-capralba|IT09|Capralba|45.44|9.64|4|1941|3180645
pl-korfantow|PL79|Korfantów|50.49|17.6|4|1940|3095202
pl-gniewino|PL82|Gniewino|54.72|18.02|4|1940|3099125
pl-zebrzydowice-77|PL77|Zebrzydowice|49.89|19.67|4|1939|3080368
pl-huta-stara-b|PL83|Huta Stara B|50.74|19.13|4|1939|3097935
it-rocca-imperiale-marina|IT03|Rocca Imperiale Marina|40.1|16.61|4|1939|9036367
pl-lipnica-wielka-77|PL77|Lipnica Wielka|49.7|20.87|4|1938|766201
it-resuttano|IT15|Resuttano|37.68|14.03|4|1938|2523622
it-santa-maria-hoe|IT09|Santa Maria Hoè|45.74|9.37|4|1938|6535359
pl-cieszanow|PL80|Cieszanów|50.25|23.13|4|1935|774128
pl-ostrowy-nad-oksza|PL83|Ostrowy nad Okszą|50.98|19.05|4|1935|3089681
it-villa-d-ogna|IT09|Villa d'Ogna|45.9|9.93|4|1935|6535186
it-tregasio|IT09|Tregasio|45.68|9.29|4|1935|8949008
pl-radzyn-chelminski|PL73|Radzyń Chełmiński|53.39|18.94|4|1934|3087410
it-marano-lagunare|IT06|Marano Lagunare|45.76|13.17|4|1934|3174017
pl-izbica|PL75|Izbica|50.89|23.15|4|1933|770751
it-macchia|IT04|Macchia|40.65|14.98|4|1933|8949009
it-fratta-polesine|IT20|Fratta Polesine|45.03|11.64|4|1932|3176559
it-carbognano|IT07|Carbognano|42.33|12.26|4|1932|3180576
pl-biezun|PL78|Bieżuń|52.96|19.89|4|1931|3103329
it-sant-angelo-romano|IT07|Sant'Angelo Romano|42.04|12.71|4|1931|3167436
it-aymavilles|IT19|Aymavilles|45.7|7.25|4|1931|3182616
it-moniego|IT20|Moniego|45.56|12.09|4|1931|8949010
it-palazzago|IT09|Palazzago|45.75|9.53|4|1930|6534498
pl-sieniawa-77|PL77|Sieniawa|49.54|19.93|4|1929|3086001
it-bellegra|IT07|Bellegra|41.88|13.03|4|1929|3182224
it-gabbio-cereda-ramate|IT12|Gabbio-Cereda-Ramate|45.91|8.42|4|1929|8949011
it-buffalora-bettole|IT09|Buffalora-Bettole|45.5|10.28|4|1928|8949012
it-materdomini|IT13|Materdomini|40.66|17.96|4|1928|8949013
it-pederobba|IT20|Pederobba|45.88|11.95|4|1927|3171336
pl-biskupiec-85|PL85|Biskupiec|53.5|19.35|4|1927|7534548
pl-niedomice|PL77|Niedomice|50.11|20.9|4|1926|764002
it-pombia|IT12|Pombia|45.66|8.63|4|1926|3170346
it-accettura|IT02|Accettura|40.49|16.16|4|1926|3183554
pl-lubniewice|PL76|Lubniewice|52.52|15.25|4|1924|3092894
pl-czarkow|PL83|Czarków|50.02|18.91|4|1924|3101198
it-macine-borgo-loreto|IT10|Macine-Borgo Loreto|43.49|13.09|4|1923|8949014
it-ottava|IT14|Ottava|40.79|8.48|4|1923|8949015
pl-godow|PL83|Godów|49.92|18.48|4|1922|3099084
it-san-lorenzo-nuovo|IT07|San Lorenzo Nuovo|42.69|11.91|4|1921|3168109
it-san-giacomo-06|IT06|San Giacomo|46.17|12.98|4|1921|3220192
it-moneglia|IT08|Moneglia|44.24|9.49|4|1920|3173159
it-san-vincenzo-05|IT05|San Vincenzo|44.74|11.44|4|1920|8949016
pl-tuczno|PL87|Tuczno|53.19|16.15|4|1919|3083026
it-collemeto|IT13|Collemeto|40.21|18.1|4|1919|3178370
pl-lapczyca|PL77|Łapczyca|49.96|20.38|4|1918|766793
it-baratte|IT12|Baratte|45.11|7.24|4|1918|8949018
it-lucca-sicula|IT15|Lucca Sicula|37.58|13.31|4|1917|2524361
it-trecasali|IT05|Trecasali|44.94|10.27|4|1917|3165276
pl-grzeska|PL80|Grzęska|50.08|22.45|4|1915|771286
it-pedace-perito|IT03|Pedace-Perito|39.28|16.34|4|1915|2523853
it-laconi|IT14|Laconi|39.85|9.05|4|1915|2524479
it-orgiano|IT20|Orgiano|45.33|11.46|4|1914|3171965
it-roccelletta|IT03|Roccelletta|38.81|16.6|4|1914|8714328
it-taurasi|IT04|Taurasi|41.01|14.96|4|1913|3165900
it-piuro|IT09|Piuro|46.33|9.42|4|1913|3170603
it-gatteo-a-mare|IT05|Gatteo a Mare|44.17|12.44|4|1912|3215109
it-monticello-d-alba|IT12|Monticello d'Alba|44.72|7.94|4|1911|6534364
it-pasturo|IT09|Pasturo|45.95|9.44|4|1911|6535354
it-metato|IT16|Metato|43.77|10.37|4|1911|8949019
it-mendicino|IT03|Mendicino|39.26|16.19|4|1910|2524180
pl-golina-86|PL86|Golina|51.91|17.48|4|1909|3098950
it-san-pancrazio|IT05|San Pancrazio|44.36|12.08|4|1909|3167909
pl-jutrosin|PL86|Jutrosin|51.65|17.17|4|1908|3096999
pl-garcz|PL82|Garcz|54.35|18.1|4|1908|3099498
pl-tykocin|PL81|Tykocin|53.21|22.77|4|1907|756484
it-albiano-magra|IT16|Albiano Magra|44.18|9.92|4|1907|3183324
it-magliano-alpi|IT12|Magliano Alpi|44.46|7.82|4|1906|3174262
it-acconia|IT03|Acconia|38.84|16.27|4|1906|8949020
pl-modliborzyce|PL75|Modliborzyce|50.75|22.33|4|1904|764531
it-roncanova|IT20|Roncanova|45.14|11.1|4|1904|8181698
it-quattro-strade|IT09|Quattro Strade|45.7|9.38|4|1904|8949021
it-santa-severina|IT03|Santa Severina|39.15|16.91|4|1903|2523286
it-mordano|IT05|Mordano|44.4|11.81|4|1903|3172610
pl-podegrodzie|PL77|Podegrodzie|49.58|20.59|4|1902|761921
pl-chodecz|PL73|Chodecz|52.41|19.03|4|1902|3101689
it-bottega|IT10|Bottega|43.85|12.75|4|1902|8949022
pl-biszcza|PL75|Biszcza|50.4|22.65|4|1901|775888
it-ponte-nossa|IT09|Ponte Nossa|45.87|9.88|4|1901|3170237
it-valenzatico|IT16|Valenzatico|43.87|10.96|4|1901|8949023
pl-wisniowa|PL77|Wiśniowa|49.79|20.12|4|1900|755572
pl-stezyca-75|PL75|Stężyca|51.58|21.77|4|1900|758175
pl-okocim|PL77|Okocim|49.95|20.6|4|1900|763351
pl-koden|PL75|Kodeń|51.91|23.6|4|1900|768846
pl-brzyska|PL80|Brzyska|49.82|21.39|4|1900|775010
pl-bieliny|PL84|Bieliny|50.85|20.94|4|1900|775996
pl-rokietnica-86|PL86|Rokietnica|52.51|16.75|4|1900|3087045
pl-krzyszkowice|PL77|Krzyszkowice|49.88|19.92|4|1900|3094449
pl-krzczonow|PL77|Krzczonów|49.74|19.92|4|1900|3094547
pl-gomunice|PL74|Gomunice|51.17|19.49|4|1900|3098909
it-scanno|IT01|Scanno|41.9|13.88|4|1900|3166979
it-san-giorgio|IT15|San Giorgio|38.17|14.95|4|1899|2523476
it-pinzolo|IT17|Pinzolo|46.16|10.76|4|1899|3170682
it-pertegada|IT06|Pertegada|45.72|13.04|4|1899|3217612
pl-gorno|PL80|Górno|50.28|22.15|4|1898|771790
it-ostra-vetere|IT10|Ostra Vetere|43.6|13.06|4|1898|3171787
pl-gorliczyna|PL80|Gorliczyna|50.09|22.49|4|1897|771803
it-san-giovanni-a-piro|IT04|San Giovanni A Piro|40.05|15.45|4|1897|3168258
pl-brok|PL78|Brok|52.7|21.86|4|1896|775304
it-castelluccio-inferiore|IT02|Castelluccio Inferiore|40|15.98|4|1896|2525089
it-arborea|IT14|Arborea|39.77|8.58|4|1896|2525689
it-san-teodoro|IT14|San Teodoro|40.77|9.67|4|1895|3167329
it-paesana|IT12|Paesana|44.68|7.28|4|1895|3171711
it-marcignago|IT09|Marcignago|45.25|9.08|4|1895|6534983
it-marianopoli|IT15|Marianopoli|37.6|13.92|4|1894|2524275
it-fiano|IT12|Fiano|45.22|7.53|4|1894|3177047
pl-kiszkowo|PL86|Kiszkowo|52.59|17.27|4|1893|3096200
it-quadrelle|IT04|Quadrelle|40.95|14.64|4|1893|3169734
it-avio|IT17|Avio|45.73|10.94|4|1893|3182625
it-dolina|IT06|Dolina|45.6|13.86|4|1892|3168408
it-pancalieri|IT12|Pancalieri|44.83|7.59|4|1892|3171533
it-gaiarine|IT20|Gaiarine|45.88|12.48|4|1892|3176420
pl-swinna|PL83|Świnna|49.66|19.25|4|1891|3083958
pl-dobieszowice|PL83|Dobieszowice|50.4|19.01|4|1891|3100382
it-basaluzzo|IT12|Basaluzzo|44.77|8.7|4|1891|6535530
pl-siemiechow|PL77|Siemiechów|49.85|20.91|4|1890|759317
pl-plesna|PL77|Pleśna|49.93|20.95|4|1890|762056
it-castelluccio-dei-sauri|IT13|Castelluccio dei Sauri|41.3|15.48|4|1890|6535308
it-stilo|IT03|Stilo|38.48|16.47|4|1889|2522997
it-castanea-delle-furie|IT15|Castanea delle Furie|38.26|15.52|4|1888|2525104
pl-wlen|PL72|Wleń|51.02|15.67|4|1888|3081748
it-pieve-vergonte|IT12|Pieve Vergonte|46.01|8.26|4|1888|3170726
it-la-martella|IT02|La Martella|40.66|16.54|4|1888|3173853
it-baucina|IT15|Baucina|37.93|13.54|4|1887|2525583
it-collecorvino|IT01|Collecorvino|42.46|14.02|4|1887|3178415
it-matinella|IT04|Matinella|40.5|15.07|4|1887|8949025
it-torviscosa|IT06|Torviscosa|45.82|13.28|4|1886|3165363
it-arpaia|IT04|Arpaia|41.04|14.55|4|1886|3182810
it-castello|IT09|Castello|45.95|8.68|4|1885|8949026
it-malles-venosta|IT17|Malles Venosta|46.69|10.55|4|1884|3174144
it-sarnano|IT10|Sarnano|43.03|13.3|4|1883|3167119
it-casina|IT05|Casina|44.51|10.5|4|1883|3179844
it-montano|IT09|Montano|45.79|9.02|4|1883|8949027
pl-regulice|PL77|Regulice|50.08|19.53|4|1882|3087246
it-motta|IT20|Motta|45.6|11.5|4|1882|3172514
it-giffone|IT03|Giffone|38.44|16.15|4|1881|2524613
it-gissi|IT01|Gissi|42.02|14.54|4|1881|3176064
it-baldissero-torinese|IT12|Baldissero Torinese|45.07|7.81|4|1881|3182461
it-aiello-del-sabato|IT04|Aiello del Sabato|40.89|14.82|4|1881|3183388
it-san-pierino|IT16|San Pierino|43.71|10.81|4|1881|8949028
it-senna-comasco|IT09|Senna Comasco|45.76|9.11|4|1880|6535754
it-maierato|IT03|Maierato|38.71|16.18|4|1879|2524328
it-bagnolo-del-salento|IT13|Bagnolo del Salento|40.15|18.35|4|1879|3182502
it-ambivere|IT09|Ambivere|45.72|9.55|4|1879|6534953
it-briatico|IT03|Briatico|38.72|16.03|4|1878|2525501
it-cardinale|IT03|Cardinale|38.65|16.39|4|1877|2525358
pl-mniow|PL84|Mniów|51.01|20.48|4|1876|764578
it-montefalcione|IT04|Montefalcione|40.96|14.88|4|1876|3172942
it-tresivio|IT09|Tresivio|46.18|9.94|4|1876|6534460
it-bagnarola|IT06|Bagnarola|45.87|12.86|4|1875|3182547
it-paitone|IT09|Paitone|45.55|10.4|4|1875|6535789
it-rassina|IT16|Rassina|43.65|11.84|4|1874|3169580
it-male|IT17|Malè|46.35|10.91|4|1872|3174186
pl-lyski|PL83|Lyski|50.12|18.39|4|1871|3092622
it-amandola|IT10|Amandola|42.98|13.35|4|1871|3183129
it-rocchetta-sant-antonio|IT13|Rocchetta Sant'Antonio|41.1|15.46|4|1870|3169109
it-paduli|IT04|Paduli|41.17|14.89|4|1870|3171715
it-mignano-monte-lungo|IT04|Mignano Monte Lungo|41.41|13.99|4|1870|3173439
it-vietri-di-potenza|IT02|Vietri di Potenza|40.6|15.51|4|1869|3164386
it-rottofreno|IT05|Rottofreno|45.06|9.55|4|1869|3168879
it-bagno-roselle|IT16|Bagno Roselle|42.81|11.14|4|1869|3182493
it-gargallo|IT12|Gargallo|45.73|8.43|4|1869|6535444
it-ponte-pattoli|IT18|Ponte Pattoli|43.18|12.43|4|1869|8659006
it-linarolo|IT09|Linarolo|45.16|9.27|4|1868|6535212
it-borghetto-melara|IT16|Borghetto-Melara|44.1|9.99|4|1868|8949029
it-ripa-teatina|IT01|Ripa Teatina|42.37|14.24|4|1867|3169300
it-pralungo|IT12|Pralungo|45.59|8.04|4|1866|3169950
pl-wrzasowice|PL77|Wrząsowice|49.96|19.95|4|1865|3081330
it-santa-giustina-05|IT05|Santa Giustina|44.07|12.49|4|1865|3167637
it-laurenzana|IT02|Laurenzana|40.46|15.97|4|1865|3175037
it-contursi-terme|IT04|Contursi Terme|40.65|15.24|4|1865|3178151
it-carmignano|IT16|Carmignano|43.81|11.01|4|1865|3180494
it-san-biagio|IT20|San Biagio|45.38|11.74|4|1865|8949030
it-truccazzano|IT09|Truccazzano|45.48|9.47|4|1864|3165128
it-farra-d-alpago|IT20|Farra d'Alpago|46.12|12.36|4|1864|3177178
it-ala-dei-sardi|IT14|Alà dei Sardi|40.65|9.33|4|1864|3183372
it-martignana-di-po|IT09|Martignana di Po|45.01|10.38|4|1864|6535235
it-monvalle|IT09|Monvalle|45.86|8.63|4|1863|6535110
it-urbisaglia|IT10|Urbisaglia|43.19|13.37|4|1862|3165033
it-lacedonia|IT04|Lacedonia|41.05|15.42|4|1862|3175334
it-monghidoro|IT05|Monghidoro|44.22|11.32|4|1861|3173145
it-casalfiumanese|IT05|Casalfiumanese|44.3|11.62|4|1861|3180192
it-peia|IT09|Peia|45.8|9.9|4|1861|6534500
pl-iwonicz-zdroj|PL80|Iwonicz-Zdrój|49.56|21.79|4|1860|770759
it-buccheri|IT15|Buccheri|37.12|14.85|4|1860|2525492
pl-wieszowa|PL83|Wieszowa|50.38|18.76|4|1860|3082061
it-domio|IT06|Domio|45.61|13.83|4|1860|8949031
pl-gardawice|PL83|Gardawice|50.12|18.8|4|1859|3099494
pl-poreba-wielka|PL77|Poręba Wielka|50.01|19.28|4|1858|3088268
pl-liskow|PL86|Lisków|51.83|18.4|4|1858|3093192
it-castiglion-fibocchi|IT16|Castiglion Fibocchi|43.53|11.76|4|1858|3179406
it-motta-san-giovanni|IT03|Motta San Giovanni|38.01|15.71|4|1857|2524043
pl-kwaczala|PL77|Kwaczała|50.06|19.49|4|1857|3094105
it-borgone-susa|IT12|Borgone Susa|45.12|7.24|4|1857|3181782
it-vermiglio|IT17|Vermiglio|46.3|10.69|4|1856|3164540
it-vejano|IT07|Vejano|42.22|12.09|4|1856|3164645
it-pianello-val-tidone|IT05|Pianello Val Tidone|44.95|9.41|4|1856|3170981
it-malalbergo|IT05|Malalbergo|44.72|11.53|4|1854|3174198
it-civezzano|IT17|Civezzano|46.09|11.18|4|1854|3178606
pl-zawichost|PL84|Zawichost|50.81|21.85|4|1853|753611
it-montanara|IT09|Montanara|45.14|10.72|4|1853|3173077
it-secugnago|IT09|Secugnago|45.23|9.59|4|1852|3166829
it-san-carlo|IT05|San Carlo|44.8|11.41|4|1851|3168500
it-pescopagano|IT02|Pescopagano|40.83|15.4|4|1851|3171127
pl-pogorze|PL83|Pogórze|49.8|18.84|4|1851|7534412
it-canonica|IT09|Canonica|45.66|9.29|4|1851|8949032
it-savarna-conventello|IT05|Savarna-Conventello|44.51|12.11|4|1850|8949033
it-sala-al-barro|IT09|Sala al Barro|45.82|9.36|4|1850|8949034
it-vallefiorita|IT03|Vallefiorita|38.78|16.46|4|1849|2522803
it-ca-de-fabbri|IT05|Cà Dè Fabbri|44.62|11.46|4|1849|8949035
it-varna|IT17|Varna|46.74|11.64|4|1848|3164691
it-castagnole-piemonte|IT12|Castagnole Piemonte|44.9|7.57|4|1847|6535389
it-pollenza|IT10|Pollenza|43.27|13.35|4|1846|3170372
it-predore|IT09|Predore|45.68|10.01|4|1845|3169872
it-cortemilia|IT12|Cortemilia|44.58|8.19|4|1845|3177976
pl-skarbimierz-osiedle|PL79|Skarbimierz Osiedle|50.85|17.42|4|1845|7535938
pl-konczyce-wielkie|PL83|Kończyce Wielkie|49.84|18.64|4|1844|3095335
it-ventoso|IT05|Ventoso|44.59|10.69|4|1844|3164578
pl-mordy|PL78|Mordy|52.21|22.52|4|1843|764407
it-santo-stefano-al-mare|IT08|Santo Stefano al Mare|43.84|7.9|4|1842|3167251
it-merlara|IT20|Merlara|45.17|11.45|4|1842|3173544
it-seneghe|IT14|Seneghe|40.08|8.61|4|1840|3166746
it-varzo|IT12|Varzo|46.21|8.25|4|1839|3164684
it-litta-parodi-cascinagrossa|IT12|Litta Parodi-Cascinagrossa|44.87|8.71|4|1839|8949036
it-rubiana|IT12|Rubiana|45.14|7.38|4|1838|3168823
it-palestro|IT09|Palestro|45.3|8.53|4|1838|3171605
pl-zbuczyn|PL78|Zbuczyn|52.09|22.44|4|1836|753531
it-giurdignano|IT13|Giurdignano|40.12|18.43|4|1836|3176044
it-brentonico|IT17|Brentonico|45.82|10.96|4|1836|3181559
it-bisaccia-nuova|IT04|Bisaccia Nuova|41.01|15.36|4|1836|9036369
it-cassinetta-di-lugagnano|IT09|Cassinetta di Lugagnano|45.42|8.91|4|1835|6534936
pl-stare-pole|PL82|Stare Pole|54.06|19.21|3|1834|3084859
it-sturno|IT04|Sturno|41.02|15.11|3|1834|3166056
it-san-lorenzo-maggiore|IT04|San Lorenzo Maggiore|41.25|14.62|3|1834|3168110
it-megliadino-san-fidenzio|IT20|Megliadino San Fidenzio|45.22|11.52|3|1834|6534623
it-bertipaglia|IT20|Bertipaglia|45.32|11.89|3|1834|8949037
it-san-marco-d-alunzio|IT15|San Marco d'Alunzio|38.07|14.7|3|1833|2523425
pl-toporzysko|PL77|Toporzysko|49.62|19.8|3|1833|3083275
it-poiano|IT20|Poiano|45.47|11.02|3|1833|3170412
it-ostellato|IT05|Ostellato|44.75|11.94|3|1833|3171808
it-lenno|IT09|Lenno|45.97|9.19|3|1833|3174893
it-oleggio-castello|IT12|Oleggio Castello|45.75|8.53|3|1833|6535835
pl-mikstat|PL86|Mikstat|51.53|17.97|3|1832|3091817
it-mediglia|IT09|Mediglia|45.4|9.33|3|1832|6534224
it-ponza|IT07|Ponza|40.9|12.96|3|1831|3170189
it-forenza|IT02|Forenza|40.86|15.85|3|1831|3176757
it-ceranova|IT09|Ceranova|45.26|9.24|3|1831|6535791
it-arcavacata|IT03|Arcavacata|39.36|16.21|3|1831|8378911
pl-lubomierz-77|PL77|Lubomierz|49.61|20.2|3|1830|765857
it-mosorrofa|IT03|Mosorrofa|38.1|15.71|3|1830|2524046
pl-mosty|PL82|Mosty|54.61|18.5|3|1830|3091377
it-villandro|IT17|Villandro|46.63|11.54|3|1830|6534797
it-san-giovanni-in-croce|IT09|San Giovanni in Croce|45.07|10.37|3|1829|3168242
it-ripalta-nuova|IT09|Ripalta Nuova|45.33|9.69|3|1828|3169306
pl-laszki|PL80|Laszki|50.02|22.9|3|1827|766686
it-montelupone|IT10|Montelupone|43.34|13.57|3|1827|3172860
it-capaccio|IT04|Capaccio|40.42|15.08|3|1827|3180746
it-calvello|IT02|Calvello|40.47|15.85|3|1827|3181155
it-san-donato|IT16|San Donato|43.7|10.79|3|1827|8949038
pl-wisniowa-80|PL80|Wiśniowa|49.87|21.66|3|1826|755571
pl-pszczew|PL76|Pszczew|52.48|15.78|3|1826|3087710
it-nus|IT19|Nus|45.74|7.47|3|1826|6535075
it-padiglione|IT10|Padiglione|43.85|12.72|3|1826|8949039
it-caronia|IT15|Caronia|38.02|14.44|3|1825|2525344
pl-pecna|PL86|Pecna|52.18|16.8|3|1825|3089301
pl-przedzel|PL80|Przędzel|50.49|22.22|3|1823|761187
it-terlano|IT17|Terlano|46.53|11.25|3|1823|3165789
pl-jodlowka|PL80|Jodłówka|49.89|22.47|3|1822|770034
pl-rytwiany|PL84|Rytwiany|50.53|21.21|3|1821|759814
it-morrovalle|IT10|Morrovalle|43.32|13.6|3|1821|3172564
pl-kluszkowce|PL77|Kluszkowce|49.45|20.3|3|1820|768987
it-pieve-del-cairo|IT09|Pieve del Cairo|45.05|8.8|3|1820|3170757
it-villair-amerique|IT19|Villair-Amerique|45.75|7.39|3|1820|8949040
pl-bolecin|PL77|Bolęcin|50.12|19.48|3|1819|3102997
it-podenzana|IT16|Podenzana|44.21|9.94|3|1819|3170538
it-pedaso|IT10|Pedaso|43.1|13.84|3|1818|3171339
it-castiglione-di-sicilia|IT15|Castiglione di Sicilia|37.88|15.12|3|1817|2525079
it-palazzo|IT18|Palazzo|43.1|12.56|3|1817|3171644
pl-lubomierz|PL72|Lubomierz|51.01|15.51|3|1816|3092866
it-santa-maria-codifiume|IT05|Santa Maria Codifiume|44.66|11.65|3|1816|3167560
it-geraci-siculo|IT15|Geraci Siculo|37.86|14.15|3|1815|2524641
pl-mlynary|PL85|Młynary|54.19|19.72|3|1815|3091641
it-casola-valsenio|IT05|Casola Valsenio|44.22|11.62|3|1815|3179830
it-meana-sardo|IT14|Meana Sardo|39.94|9.07|3|1813|2524197
it-berra|IT05|Berra|44.98|11.98|3|1812|3182146
it-grinzane-cavour|IT12|Grinzane Cavour|44.65|8|3|1812|6535853
pl-wielowies|PL83|Wielowieś|50.51|18.62|3|1811|3082206
it-pila|IT18|Pila|43.05|12.33|3|1811|3170711
pl-lobodno|PL83|Łobodno|50.93|18.99|3|1810|3093156
it-montanaso-lombardo|IT09|Montanaso Lombardo|45.34|9.47|3|1810|3173073
it-ospedaletto-lodigiano|IT09|Ospedaletto Lodigiano|45.17|9.58|3|1808|6535369
it-brenno-useria|IT09|Brenno Useria|45.86|8.88|3|1808|8949041
it-quero|IT20|Quero|45.92|11.93|3|1807|3169673
it-trestina|IT18|Trestina|43.37|12.24|3|1806|8394393
it-neive-borgonovo|IT12|Neive-Borgonovo|44.72|8.12|3|1806|9036370
it-sissa|IT05|Sissa|44.96|10.26|3|1805|3166490
it-torrion-quartara|IT12|Torrion Quartara|45.42|8.61|3|1805|8949042
it-trivento|IT11|Trivento|41.77|14.55|3|1804|3165153
it-campagnola-20|IT20|Campagnola|45.36|11.05|3|1804|8949043
it-verzino|IT03|Verzino|39.31|16.86|3|1803|2522779
it-valvasone|IT06|Valvasone|45.99|12.87|3|1802|3164745
it-secli|IT13|Seclì|40.12|18.11|3|1802|3166831
it-santa-cristina|IT09|Santa Cristina|45.16|9.4|3|1802|3167678
it-cembra|IT17|Cembra|46.17|11.22|3|1802|3179184
it-mosso|IT12|Mosso|45.65|8.14|3|1802|6535865
it-bastia|IT20|Bastia|45.39|11.65|3|1802|8949044
it-gasperina|IT03|Gasperina|38.74|16.51|3|1801|2524656
it-sindia|IT14|Sindia|40.3|8.66|3|1801|3166513
it-castro|IT13|Castro|40.01|18.43|3|1801|6535652
pl-wolka-niedzwiedzka|PL80|Wólka Niedźwiedzka|50.24|22.19|3|1800|754912
pl-urzejowice|PL80|Urzejowice|50.01|22.46|3|1800|756313
pl-stare-juchy|PL85|Stare Juchy|53.92|22.17|3|1800|758332
pl-sietesz|PL80|Sietesz|49.99|22.35|3|1800|759234
pl-rzekun|PL78|Rzekuń|53.05|21.62|3|1800|759757
pl-polomia-80|PL80|Połomia|49.9|21.89|3|1800|761582
pl-piatnica|PL81|Piątnica|53.2|22.1|3|1800|762366
pl-pawlosiow|PL80|Pawłosiów|50|22.65|3|1800|762551
pl-ostrow|PL80|Ostrów|49.97|22.79|3|1800|762904
pl-olesnica-84|PL84|Oleśnica|50.45|21.06|3|1800|763268
pl-lubycza-krolewska|PL75|Lubycza Królewska|50.34|23.52|3|1800|765835
pl-kamionka|PL75|Kamionka|51.47|22.46|3|1800|769640
pl-jednorozec|PL78|Jednorożec|53.14|21.05|3|1800|770160
pl-gorki|PL80|Górki|49.64|22.04|3|1800|771842
pl-baboszewo|PL78|Baboszewo|52.68|20.26|3|1800|776553
pl-winsko|PL72|Wińsko|51.47|16.61|3|1800|3081895
pl-siekierczyn|PL72|Siekierczyn|51.12|15.19|3|1800|3086045
pl-siedlisko|PL76|Siedlisko|51.77|15.81|3|1800|3086054
pl-rozdrazew|PL86|Rozdrażew|51.78|17.5|3|1800|3086903
pl-renska-wies|PL79|Reńska Wieś|50.32|18.13|3|1800|3087203
pl-luszowice|PL77|Luszowice|50.17|19.4|3|1800|3092676
pl-lipinki-luzyckie|PL76|Lipinki Łużyckie|51.64|15|3|1800|3093315
pl-krosnice|PL72|Krośnice|51.48|17.36|3|1800|3094639
pl-kozminek|PL86|Koźminek|51.8|18.34|3|1800|3094849
pl-jezow-sudecki|PL72|Jeżów Sudecki|50.94|15.74|3|1800|3097130
pl-gostycyn|PL73|Gostycyn|53.49|17.81|3|1800|3098629
pl-cieszkow|PL72|Cieszków|51.63|17.36|3|1800|3101330
pl-ostrowek|PL78|Ostrówek|52.39|21.37|3|1800|7534286
it-brenta|IT09|Brenta|45.89|8.68|3|1798|6534911
it-borgo-melano|IT12|Borgo Melano|45.02|7.58|3|1797|8949045
it-marittima|IT13|Marittima|40|18.4|3|1796|2524253
it-barbariga|IT09|Barbariga|45.41|10.05|3|1796|6535187
it-campitello|IT09|Campitello|45.09|10.61|3|1795|3181004
it-cercenasco|IT12|Cercenasco|44.86|7.5|3|1795|6535266
it-santo-stefano|IT03|Santo Stefano|39.35|16.2|3|1795|8949046
it-copiano|IT09|Copiano|45.2|9.32|3|1794|3178140
pl-przyborow-83|PL83|Przyborów|49.62|19.39|3|1793|3087896
it-finale|IT15|Finale|38.02|14.16|3|1792|2524750
it-marciana-marina|IT16|Marciana Marina|42.8|10.19|3|1792|3173996
pl-sarnow|PL83|Sarnów|50.37|19.15|3|1791|3086253
it-albareto|IT05|Albareto|44.69|10.97|3|1791|8949047
it-bagnara-di-romagna|IT05|Bagnara di Romagna|44.39|11.83|3|1790|3182548
pl-mrozy-78|PL78|Mrozy|52.02|20.37|3|1789|764293
pl-skalmierzyce|PL86|Skalmierzyce|51.7|17.96|3|1789|3085855
it-san-giovanni|IT15|San Giovanni|37.74|15.16|3|1789|8949048
it-monte-san-pietrangeli|IT10|Monte San Pietrangeli|43.19|13.58|3|1788|3172752
it-san-giovanni-san-bernardino|IT05|San Giovanni-San Bernardino|44.79|9.61|3|1788|8949049
it-narbolia|IT14|Narbolia|40.05|8.58|3|1787|3172380
pl-debowiec-83|PL83|Dębowiec|49.81|18.72|3|1786|3100515
it-pieve-fosciana|IT16|Pieve Fosciana|44.13|10.41|3|1785|3170740
it-mercallo|IT09|Mercallo|45.75|8.67|3|1784|3173573
pl-strzyzowice|PL83|Strzyżowice|50.39|19.08|3|1783|3084353
it-tamai|IT06|Tamai|45.92|12.57|3|1783|3165954
it-san-martino-in-passiria|IT17|San Martino in Passiria|46.78|11.23|3|1783|3168043
it-nusco|IT04|Nusco|40.89|15.09|3|1783|3172134
it-san-giorgio-al-tagliamento-pozzi|IT20|San Giorgio al Tagliamento-Pozzi|45.8|12.96|3|1782|3217986
pl-rotmanka|PL82|Rotmanka|54.27|18.6|3|1782|7576449
it-bargagli|IT08|Bargagli|44.45|9.09|3|1781|3182357
pl-przedecz|PL86|Przedecz|52.33|18.9|3|1780|3087992
pl-pepowo|PL86|Pępowo|51.77|17.13|3|1780|3089276
it-tavernelle-10|IT10|Tavernelle|43.73|12.88|3|1780|3165880
it-serra-san-quirico|IT10|Serra San Quirico|43.45|13.02|3|1780|3166655
it-forcoli|IT16|Forcoli|43.6|10.71|3|1780|3176758
it-vigolo-vattaro|IT17|Vigolo Vattaro|46.01|11.2|3|1779|3164323
it-lamon|IT20|Lamon|46.05|11.75|3|1779|3175189
it-pozzilli|IT11|Pozzilli|41.51|14.06|3|1778|3170006
it-gorno|IT09|Gorno|45.86|9.84|3|1778|3175981
it-caniezza|IT20|Caniezza|45.85|11.9|3|1778|8949050
it-bianze|IT12|Bianzè|45.31|8.12|3|1777|3182068
it-staletti|IT03|Staletti|38.76|16.54|3|1776|2523004
it-parona-09|IT09|Parona|45.28|8.75|3|1776|3171450
it-piansano|IT07|Piansano|42.52|11.83|3|1775|3170931
it-dragonea|IT04|Dragonea|40.68|14.71|3|1775|8949051
it-lucugnano|IT13|Lucugnano|39.93|18.32|3|1773|2524360
it-zocca|IT05|Zocca|44.35|10.99|3|1773|3163858
it-laigueglia|IT08|Laigueglia|43.98|8.16|3|1773|3175239
it-taibon-agordino|IT20|Taibon Agordino|46.3|12.01|3|1772|3165978
it-durazzano|IT04|Durazzano|41.06|14.45|3|1772|3177444
it-carano|IT04|Carano|41.21|13.91|3|1772|3180591
it-costigliole-d-asti|IT12|Costigliole d'Asti|44.79|8.18|3|1771|3177881
it-galatro|IT03|Galatro|38.46|16.11|3|1769|2524677
it-sarule|IT14|Sarule|40.23|9.17|3|1769|3167105
it-sant-agata-di-puglia|IT13|Sant'Agata di Puglia|41.15|15.38|3|1769|3167646
it-ripi|IT07|Ripi|41.61|13.42|3|1769|3169295
it-musano|IT20|Musano|45.73|12.12|3|1768|3172429
it-magnano-in-riviera|IT06|Magnano in Riviera|46.22|13.19|3|1768|3174245
it-boschetto|IT09|Boschetto|45.17|10.03|3|1768|3181702
it-solferino|IT09|Solferino|45.37|10.57|3|1767|3166427
it-chiassa-tregozzano|IT16|Chiassa-Tregozzano|43.51|11.89|3|1767|6544081
it-bivio-di-capanelle|IT07|Bivio di Capanelle|42.12|12.59|3|1767|8949052
pl-jozefow-78|PL78|Józefów|52.19|20.7|3|1766|769979
it-fontanelle|IT20|Fontanelle|45.83|12.47|3|1766|3176805
it-firenzuola|IT16|Firenzuola|44.12|11.38|3|1765|3176952
it-gais|IT17|Gais|46.84|11.95|3|1764|3176410
pl-koszyce|PL77|Koszyce|49.97|20.94|3|1763|767940
pl-binarowa|PL77|Binarowa|49.76|21.23|3|1763|775917
it-salassa|IT12|Salassa|45.36|7.68|3|1763|3168689
it-valle-santa|IT07|Valle Santa|41.95|12.32|3|1763|7577048
pl-klodawa-76|PL76|Kłodawa|52.79|15.21|3|1762|3096078
pl-dziemiany|PL82|Dziemiany|54.01|17.77|3|1762|3099878
it-ariano-20|IT20|Ariano|44.95|12.12|3|1762|3182852
it-san-biagio-09|IT09|San Biagio|45.1|10.85|3|1762|8949053
it-vallata|IT04|Vallata|41.04|15.25|3|1760|3164895
it-gironico-al-piano|IT09|Gironico al Piano|45.8|9|3|1760|6534474
it-monti|IT14|Monti|40.81|9.33|3|1759|3172703
it-caianello|IT04|Caianello|41.31|14.09|3|1758|3181269
pl-przyborow|PL77|Przyborów|50.03|20.66|3|1757|761101
it-ortucchio|IT01|Ortucchio|41.96|13.65|3|1757|3171882
pl-nowe-brzesko|PL77|Nowe Brzesko|50.13|20.38|3|1756|763676
it-villa-san-pietro|IT14|Villa San Pietro|39.04|9|3|1756|2523385
it-stabbia|IT16|Stabbia|43.78|10.83|3|1755|3166223
it-contessa-entellina|IT15|Contessa Entellina|37.73|13.18|3|1754|2524940
it-castel-di-judica|IT15|Castel di Judica|37.49|14.65|3|1754|2525101
it-falzes|IT17|Falzes|46.81|11.88|3|1754|3177231
it-marchesino-bovo|IT20|Marchesino-Bovo|45.37|11|3|1754|3181640
it-attigliano|IT18|Attigliano|42.52|12.29|3|1754|3182693
it-la-rotta|IT16|La Rotta|43.66|10.68|3|1754|8949054
pl-jezewo|PL73|Jeżewo|53.51|18.49|3|1753|3097194
it-jonadi|IT03|Jonadi|38.63|16.06|3|1753|6534832
it-longone-al-segrino|IT09|Longone al Segrino|45.81|9.25|3|1753|6535129
it-sesto-cremonese|IT09|Sesto Cremonese|45.18|9.91|3|1753|8949055
it-camigliano|IT04|Camigliano|41.18|14.21|3|1752|3181086
it-maresso|IT09|Maresso|45.69|9.36|3|1752|8949056
it-nurachi|IT14|Nurachi|39.97|8.54|3|1751|2523990
it-fregona|IT20|Fregona|46.01|12.34|3|1751|3176543
it-noviglio|IT09|Noviglio|45.36|9.05|3|1751|6535767
it-campanella-gianforma|IT15|Campanella-Gianforma|36.93|14.83|3|1750|8949057
it-selva-del-montello|IT20|Selva del Montello|45.79|12.14|3|1749|3218756
it-lucignano|IT16|Lucignano|43.27|11.75|3|1748|3174520
it-milzano|IT09|Milzano|45.27|10.2|3|1748|6534551
it-sant-andrea-frius|IT14|Sant'Andrea Frius|39.48|9.17|3|1747|2523312
pl-michow|PL75|Michów|51.53|22.31|3|1746|764926
it-roccaforzata|IT13|Roccaforzata|40.44|17.39|3|1746|3169176
it-bagnoli-di-sopra|IT20|Bagnoli di Sopra|45.19|11.88|3|1745|3182513
it-narcao|IT14|Narcao|39.17|8.68|3|1744|2524024
it-visano|IT09|Visano|45.32|10.37|3|1744|3164061
it-mel|IT20|Mel|46.06|12.09|3|1744|3173644
it-andezeno|IT12|Andezeno|45.03|7.87|3|1744|3183081
it-premariacco|IT06|Premariacco|46.06|13.39|3|1743|3169862
it-caltignaga|IT12|Caltignaga|45.52|8.59|3|1743|3181168
it-papozze-20|IT20|Papozze|44.99|12.03|3|1743|6534627
it-fonte-umano-san-martino-alta|IT01|Fonte Umano-San Martino Alta|42.52|14.11|3|1743|8949058
it-giuliana|IT15|Giuliana|37.67|13.24|3|1742|2524598
it-montjovet|IT19|Montjovet|45.71|7.67|3|1742|3172658
it-morgex|IT19|Morgex|45.76|7.04|3|1741|3172600
it-zungri|IT03|Zungri|38.66|15.98|3|1741|6535726
pl-kuznica|PL81|Kuźnica|53.51|23.65|3|1740|766927
it-colle-di-fuori|IT07|Colle di Fuori|41.8|12.81|3|1740|3178406
it-serravalle|IT05|Serravalle|44.97|12.05|3|1738|3215752
pl-brody-84|PL84|Brody|51.02|21.22|3|1737|775318
it-donori|IT14|Donorì|39.43|9.13|3|1736|2524831
pl-wielichowo|PL86|Wielichowo|52.12|16.35|3|1736|3082299
pl-raczna|PL77|Rączna|50.01|19.77|3|1736|3087559
pl-chroscina|PL79|Chróścina|50.62|17.37|3|1736|7576332
it-ponton-dell-elce|IT07|Ponton dell'Elce|42.02|12.24|3|1736|8949059
it-pagliarone|IT04|Pagliarone|40.63|14.91|3|1736|8949060
it-bosco|IT20|Bosco|45.44|11.8|3|1735|3181691
it-guidomandri-marina|IT15|Guidomandri Marina|38.05|15.46|3|1735|8949061
it-soleminis|IT14|Soleminis|39.35|9.18|3|1734|2523062
it-cessalto|IT20|Cessalto|45.71|12.61|3|1734|3178944
it-entratico|IT09|Entratico|45.71|9.87|3|1734|6534963
pl-panki|PL83|Panki|50.88|18.75|3|1733|3089494
it-collalbo|IT17|Collalbo|46.54|11.46|3|1733|3178447
it-affi|IT20|Affi|45.55|10.79|3|1733|3183458
pl-rajgrod|PL81|Rajgród|53.73|22.71|3|1732|760672
it-sciarborasca|IT08|Sciarborasca|44.4|8.62|3|1732|8949062
it-ripalimosani|IT11|Ripalimosani|41.61|14.66|3|1731|3169308
it-quindici|IT04|Quindici|40.86|14.65|3|1731|3169667
it-miglianico|IT01|Miglianico|42.36|14.29|3|1731|3173454
it-lecce-nei-marsi|IT01|Lecce Nei Marsi|41.93|13.68|3|1730|3174950
it-chiuro|IT09|Chiuro|46.17|9.99|3|1730|3178766
it-ponte-in-valtellina|IT09|Ponte in Valtellina|46.18|9.98|3|1730|6535135
it-casaletto-vaprio|IT09|Casaletto Vaprio|45.41|9.63|3|1729|6534986
it-cavallina|IT16|Cavallina|43.98|11.23|3|1729|8949063
it-san-demetrio-ne-vestini|IT01|San Demetrio Ne' Vestini|42.29|13.56|3|1728|3168437
it-migliaro|IT05|Migliaro|44.8|11.97|3|1728|3173446
it-sasi|IT15|Sasi|37.9|12.89|3|1728|8949064
it-piobbico|IT10|Piobbico|43.59|12.51|3|1727|3170680
it-cuasso-al-piano|IT09|Cuasso al Piano|45.89|8.88|3|1727|8949065
pl-zagnansk|PL84|Zagnańsk|50.98|20.66|3|1726|754210
pl-rudniki|PL83|Rudniki|50.88|19.25|3|1726|3086752
it-salvo-marina|IT01|Salvo Marina|42.07|14.77|3|1725|8949066
it-amaroni|IT03|Amaroni|38.79|16.45|3|1724|2525726
pl-krosno-86|PL86|Krosno|52.22|16.83|3|1724|3094636
it-paternopoli|IT04|Paternopoli|40.97|15.03|3|1724|3171382
pl-dwikozy|PL84|Dwikozy|50.74|21.79|3|1723|772822
it-sala-bolognese|IT05|Sala Bolognese|44.61|11.26|3|1723|3168700
it-bernate-ticino|IT09|Bernate Ticino|45.48|8.82|3|1723|3182149
it-battaglione-bagnara|IT09|Battaglione-Bagnara|45.12|10.07|3|1723|8949067
pl-szczurowa|PL77|Szczurowa|50.12|20.64|3|1722|757376
pl-ciasna|PL83|Ciasna|50.75|18.61|3|1722|3101446
pl-trzebinia-83|PL83|Trzebinia|49.65|19.22|3|1721|3083112
it-arqua-polesine|IT20|Arquà Polesine|45.01|11.74|3|1721|6535022
pl-rudawa|PL77|Rudawa|50.12|19.71|3|1720|3086796
it-esanatoglia|IT10|Esanatoglia|43.25|12.95|3|1720|3177349
it-ca-rainati|IT20|Ca' Rainati|45.76|11.85|3|1719|8949068
it-villanova-monferrato|IT12|Villanova Monferrato|45.18|8.48|3|1717|3164178
it-riardo|IT04|Riardo|41.26|14.15|3|1717|3169440
it-ponte|IT04|Ponte|41.22|14.7|3|1717|3170315
it-lodrino|IT09|Lodrino|45.72|10.28|3|1717|6534532
it-sinagra|IT15|Sinagra|38.08|14.85|3|1716|2523090
pl-liszki|PL77|Liszki|50.04|19.77|3|1716|3093174
it-tezze-20|IT20|Tezze|45.53|11.37|3|1716|3165702
it-lotzorai|IT14|Lotzorai|39.97|9.66|3|1715|2524363
it-vajont|IT06|Vajont|46.15|12.7|3|1715|3164969
it-giovi-ponte-alla-chiassa|IT16|Giovi-Ponte alla Chiassa|43.53|11.87|3|1715|3170302
it-montelanico|IT07|Montelanico|41.65|13.04|3|1715|3172880
it-fogliano-06|IT06|Fogliano|45.87|13.48|3|1715|3176871
it-corvaro|IT07|Corvaro|42.21|13.26|3|1715|3177941
it-tabiago-cibrone|IT09|Tabiago-Cibrone|45.76|9.27|3|1715|8949069
it-bagno|IT05|Bagno|44.66|10.76|3|1714|8949070
it-lodrone-darzo|IT17|Lodrone-Darzo|45.83|10.54|3|1713|6947000
it-gavarno-tribulina|IT09|Gavarno-Tribulina|45.72|9.78|3|1713|8949071
it-beltiglio-san-giovanni|IT04|Beltiglio-San Giovanni|41.06|14.75|3|1712|3182201
it-san-siro|IT09|San Siro|46.07|9.27|3|1712|6534436
it-stazione-montalto-coretto|IT03|Stazione Montalto-Coretto|39.41|16.24|3|1712|8949072
it-tronca|IT03|Tronca|39.25|17.11|3|1711|8949073
pl-cekcyn|PL73|Cekcyn|53.57|18.01|3|1710|3101902
it-feroleto-della-chiesa|IT03|Feroleto della Chiesa|38.47|16.07|3|1709|2524774
it-lode|IT14|Lodè|40.59|9.54|3|1709|3174639
it-piedimonte-san-germano-alta|IT07|Piedimonte San Germano Alta|41.5|13.75|3|1709|9036372
pl-olesno-77|PL77|Olesno|50.2|20.93|3|1708|763263
it-gemini|IT13|Gemini|39.91|18.19|3|1708|2524650
pl-janowice|PL83|Janowice|49.88|19.09|3|1708|3097610
it-san-pietro-capofiume|IT05|San Pietro Capofiume|44.65|11.65|3|1708|3167834
pl-jankow-przygodzki|PL86|Janków Przygodzki|51.6|17.79|3|1707|3097638
pl-czernichow|PL77|Czernichów|49.99|19.68|3|1707|3101009
it-zepponami|IT07|Zepponami|42.53|12.05|3|1707|3163887
pl-koscielec|PL83|Kościelec|50.9|19.22|3|1706|3095147
it-mason-vicentino|IT20|Mason Vicentino|45.72|11.61|3|1706|6535008
pl-stary-wisnicz|PL77|Stary Wiśnicz|49.93|20.49|3|1705|758278
pl-cisownica|PL83|Cisownica|49.72|18.76|3|1705|3101277
it-vinchiaturo|IT11|Vinchiaturo|41.49|14.59|3|1705|3164075
it-san-martino-03|IT03|San Martino|38.36|15.98|3|1704|2523421
pl-sierakow-slaski|PL83|Sieraków Śląski|50.8|18.58|3|1704|3085976
pl-mstow|PL83|Mstów|50.83|19.29|3|1704|3091323
it-ariano|IT04|Ariano|40.66|15.02|3|1704|8949074
it-san-pier-niceto|IT15|San Pier Niceto|38.16|15.35|3|1703|2523398
it-grignano|IT09|Grignano|45.62|9.54|3|1703|8949075
it-velasca|IT09|Velasca|45.63|9.36|3|1703|8949076
it-bucchianico|IT01|Bucchianico|42.3|14.18|3|1702|3181461
it-villaurbana|IT14|Villaurbana|39.89|8.78|3|1701|2522720
it-trana|IT12|Trana|45.04|7.42|3|1701|3165323
it-san-martino-della-battaglia|IT09|San Martino della Battaglia|45.44|10.6|3|1701|3168022
it-cavino|IT20|Cavino|45.52|11.88|3|1701|8949077
pl-zabierzow-bochenski|PL77|Zabierzów Bocheński|50.07|20.32|3|1700|754364
pl-wiazownica|PL80|Wiązownica|50.08|22.71|3|1700|755963
pl-siedliska-80|PL80|Siedliska|49.95|21.95|3|1700|759398
pl-owczarnia|PL78|Owczarnia|52.11|20.7|3|1700|762782
pl-ostrowek-78|PL78|Ostrówek|52.55|21.76|3|1700|762873
pl-lomazy|PL75|Łomazy|51.9|23.18|3|1700|766044
pl-leki-gorne|PL80|Łęki Górne|49.97|21.17|3|1700|766522
pl-korzenna|PL77|Korzenna|49.69|20.84|3|1700|768081
pl-jedlinsk|PL78|Jedlińsk|51.51|21.12|3|1700|770165
pl-grodzisko-dolne|PL80|Grodzisko Dolne|50.16|22.46|3|1700|771394
pl-bukowsko|PL80|Bukowsko|49.48|22.06|3|1700|774776
it-scarcelli|IT03|Scarcelli|39.4|16.02|3|1700|2523200
pl-wapno|PL86|Wapno|52.91|17.48|3|1700|3082635
pl-ujazd|PL74|Ujazd|51.6|19.92|3|1700|3082854
pl-szczepanow|PL72|Szczepanów|51.2|16.61|3|1700|3083800
pl-strzeleczki|PL79|Strzeleczki|50.46|17.86|3|1700|3084408
pl-przybiernow|PL87|Przybiernów|53.76|14.79|3|1700|3087905
pl-podgorzyn|PL72|Podgórzyn|50.83|15.68|3|1700|3088685
pl-lisewo|PL73|Lisewo|53.3|18.69|3|1700|3093226
pl-kramsk|PL86|Kramsk|52.26|18.42|3|1700|3094794
pl-jaroszowice|PL77|Jaroszowice|49.86|19.52|3|1700|3097504
pl-chocz|PL86|Chocz|51.98|17.87|3|1700|3101695
it-rotonda|IT02|Rotonda|39.95|16.04|3|1699|2523574
it-giardinello|IT15|Giardinello|38.09|13.16|3|1699|2524624
pl-olza|PL83|Olza|49.95|18.34|3|1699|3090082
pl-kroczyce|PL83|Kroczyce|50.56|19.57|3|1699|3094683
it-salaparuta|IT15|Salaparuta|37.76|13.01|3|1698|2523558
it-marzabotto|IT05|Marzabotto|44.34|11.21|3|1698|3173829
it-maccagno|IT09|Maccagno|46.04|8.73|3|1698|3174411
pl-chalupki|PL83|Chałupki|49.93|18.32|3|1697|3101856
it-serrara-fontana|IT04|Serrara Fontana|40.71|13.9|3|1697|3166657
it-satriano-di-lucania|IT02|Satriano di Lucania|40.54|15.64|3|1697|3167052
it-martignano|IT13|Martignano|40.24|18.26|3|1697|3173844
it-marano|IT20|Marano|45.46|12.12|3|1697|3219010
it-agliano-terme|IT12|Agliano Terme|44.79|8.25|3|1697|6534378
it-sovramonte|IT20|Sovramonte|46.06|11.79|3|1697|6534759
it-ripatransone|IT10|Ripatransone|43|13.76|3|1695|3169299
it-aquilonia|IT04|Aquilonia|40.99|15.48|3|1695|3182939
it-idro|IT09|Idro|45.74|10.47|3|1695|6534531
it-suno|IT12|Suno|45.63|8.54|3|1694|3166029
it-cremella|IT09|Cremella|45.74|9.3|3|1694|6535696
pl-juszczyna|PL83|Juszczyna|49.63|19.22|3|1693|3097004
pl-bojanowo-stare|PL86|Bojanowo Stare|51.99|16.58|3|1692|3103008
it-gratacasolo|IT09|Gratacasolo|45.83|10.13|3|1692|3175877
it-segusino|IT20|Segusino|45.92|11.96|3|1692|6535017
it-corneliano-d-alba|IT12|Corneliano d'Alba|44.74|7.96|3|1692|6535857
pl-sosnicowice|PL83|Sośnicowice|50.27|18.53|3|1691|3085141
it-mornago|IT09|Mornago|45.75|8.75|3|1691|3172585
it-celenza-valfortore|IT13|Celenza Valfortore|41.56|14.98|3|1691|3179212
pl-boguty-pianki|PL78|Boguty-Pianki|52.72|22.42|3|1690|775684
pl-zubrzyca-dolna|PL77|Zubrzyca Dolna|49.53|19.67|3|1690|3079987
it-ogliastro-cilento|IT04|Ogliastro Cilento|40.35|15.05|3|1690|3172098
it-nocera-umbra|IT18|Nocera Umbra|43.11|12.79|3|1690|3172242
it-villalba-15|IT15|Villalba|37.65|13.84|3|1689|2522750
pl-laziska|PL83|Łaziska|49.94|18.45|3|1689|3093791
it-telve|IT17|Telve|46.07|11.48|3|1689|3165834
it-sarsina|IT05|Sarsina|43.92|12.14|3|1688|3167110
it-calabritto|IT04|Calabritto|40.78|15.22|3|1688|3181255
it-asparetto|IT20|Asparetto|45.22|11.18|3|1688|8949078
pl-cewice|PL82|Cewice|54.44|17.73|3|1687|3101869
it-papozze|IT20|Papozze|44.98|12.17|3|1687|3171486
it-quarto-inferiore|IT05|Quarto Inferiore|44.53|11.42|3|1685|3169697
it-montemilone|IT02|Montemilone|41.03|15.97|3|1685|3172833
it-corrubbio|IT20|Corrubbio|45.49|10.9|3|1685|6693772
it-pozzuolo-del-friuli|IT06|Pozzuolo del Friuli|45.99|13.2|3|1684|3169981
it-barzana|IT09|Barzana|45.73|9.57|3|1684|3182327
it-locara|IT20|Locara|45.41|11.33|3|1684|8949079
it-zorlesco|IT09|Zorlesco|45.2|9.62|3|1684|8949080
it-mores|IT14|Mores|40.55|8.83|3|1683|3172607
it-boffalora-d-adda|IT09|Boffalora d'Adda|45.36|9.5|3|1683|3181946
it-magherno|IT09|Magherno|45.22|9.33|3|1683|6534982
it-ciavolo|IT15|Ciavolo|37.78|12.54|3|1682|2524994
it-cavenago-d-adda|IT09|Cavenago d'Adda|45.28|9.6|3|1681|3179280
it-gallo-05|IT05|Gallo|44.73|11.55|3|1680|3176359
it-oltre-brenta|IT20|Oltre Brenta|45.41|12|3|1680|8949081
it-liveri|IT04|Liveri|40.9|14.57|3|1679|3174666
it-chions|IT06|Chions|45.85|12.71|3|1679|3178780
it-brunate|IT09|Brunate|45.82|9.1|3|1679|3181484
it-capriva-del-friuli|IT06|Capriva del Friuli|45.94|13.51|3|1679|3217360
it-san-canzian-d-isonzo|IT06|San Canzian d'Isonzo|45.8|13.47|3|1679|3217467
it-teglio-veneto|IT20|Teglio Veneto|45.82|12.88|3|1678|3165847
it-badia-calavena|IT20|Badia Calavena|45.56|11.15|3|1678|3182581
pl-ulez|PL75|Ułęż|51.59|22.11|3|1677|756354
it-buttigliera-d-asti|IT12|Buttigliera d'Asti|45.02|7.95|3|1677|6535499
it-trigolo|IT09|Trigolo|45.33|9.81|3|1676|3165174
it-sorgono|IT14|Sorgono|40.03|9.1|3|1676|3166360
it-molare|IT12|Molare|44.62|8.6|3|1676|3173298
it-orentano|IT16|Orentano|43.78|10.66|3|1676|6544086
pl-kurylowka|PL80|Kuryłówka|50.3|22.47|3|1674|766962
it-bacu-abis|IT14|Bacu Abis|39.24|8.46|3|1673|2525641
pl-przywidz|PL82|Przywidz|54.2|18.32|3|1673|3087758
it-noli|IT08|Noli|44.21|8.41|3|1673|3172225
it-solbiate|IT09|Solbiate|45.79|8.93|3|1673|6534452
it-marina-san-nicola|IT07|Marina San Nicola|41.93|12.12|3|1673|6693936
pl-baranow|PL75|Baranów|51.56|22.14|3|1672|776415
it-sartirana-lomellina|IT09|Sartirana Lomellina|45.11|8.67|3|1672|3167108
it-san-fedele-intelvi|IT09|San Fedele Intelvi|45.97|9.08|3|1672|6535753
it-samatzai|IT14|Samatzai|39.48|9.03|3|1671|2523536
it-lunamatrona|IT14|Lunamatrona|39.65|8.9|3|1671|2524357
pl-mrzezyno|PL87|Mrzeżyno|54.14|15.29|3|1671|3091331
it-san-leonardo-in-passiria|IT17|San Leonardo in Passiria|46.81|11.25|3|1671|3168160
it-pannarano|IT04|Pannarano|41.01|14.7|3|1671|3171519
it-castelvetere-sul-calore|IT04|Castelvetere sul Calore|40.93|14.99|3|1671|3179448
it-suello|IT09|Suello|45.82|9.31|3|1671|6535361
pl-targowisko|PL77|Targowisko|49.98|20.29|3|1670|757063
pl-labunie|PL75|Łabunie|50.66|23.37|3|1670|766896
it-san-vittore|IT09|San Vittore|46.31|9.38|3|1670|3167175
it-cepina|IT09|Cepina|46.44|10.36|3|1670|8949082
it-rondissone|IT12|Rondissone|45.25|7.96|3|1669|3168983
it-lamie|IT13|Lamie|41.03|16.88|3|1669|8949083
pl-kalej|PL83|Kalej|50.84|18.98|3|1668|3096924
it-valdaora-di-mezzo|IT17|Valdaora di Mezzo|46.76|12.03|3|1668|3164949
it-priocca|IT12|Priocca|44.79|8.06|3|1668|6535479
it-pineta|IT17|Pineta|46.44|11.35|3|1668|8949084
pl-sopotnia-wielka|PL83|Sopotnia Wielka|49.57|19.28|3|1667|3085149
it-uggiano-montefusco|IT13|Uggiano Montefusco|40.39|17.6|3|1667|3165064
it-dosolo|IT09|Dosolo|44.95|10.64|3|1667|3177503
it-castelcucco|IT20|Castelcucco|45.83|11.88|3|1667|3179726
it-fenis|IT19|Fénis|45.73|7.5|3|1667|8949085
pl-lagow|PL76|Łagów|52.33|15.3|3|1666|3093979
it-casette-verdini|IT10|Casette Verdini|43.25|13.4|3|1666|8949086
it-pozzale-case-nuove|IT16|Pozzale-Case Nuove|43.7|10.96|3|1665|8949087
it-fanano|IT05|Fanano|44.21|10.8|3|1664|3177225
it-lu-bagnu|IT14|Lu Bagnu|40.9|8.69|3|1664|7160131
it-francica|IT03|Francica|38.62|16.1|3|1663|2524705
it-cava-d-aliga|IT15|Cava d'Aliga|36.73|14.69|3|1663|2525051
it-salice-terme|IT09|Salice Terme|44.92|9.03|3|1663|3168657
it-pollone|IT12|Pollone|45.58|8.01|3|1663|3170370
it-roncocesi|IT05|Roncocesi|44.74|10.58|3|1662|3169001
it-orio-al-serio|IT09|Orio al Serio|45.67|9.69|3|1662|3171953
it-casalincontrada|IT01|Casalincontrada|42.3|14.14|3|1662|3180182
it-torano-castello|IT03|Torano Castello|39.5|16.16|3|1661|2522924
it-ziano-di-fiemme|IT17|Ziano di Fiemme|46.29|11.56|3|1661|3163876
it-surdo|IT03|Surdo|39.33|16.2|3|1659|2522982
it-villesse|IT06|Villesse|45.87|13.44|3|1659|3164101
it-solagna|IT20|Solagna|45.82|11.72|3|1659|3166453
it-mossa|IT06|Mossa|45.94|13.55|3|1659|3172525
it-buscoldo|IT09|Buscoldo|45.09|10.7|3|1659|3181376
it-frugarolo|IT12|Frugarolo|44.84|8.68|3|1658|3176510
it-cesinali|IT04|Cesinali|40.9|14.83|3|1657|6535300
pl-skomlin|PL74|Skomlin|51.17|18.39|3|1656|3085771
it-berlingo|IT09|Berlingo|45.5|10.03|3|1656|3182154
it-aldino|IT17|Aldino|46.37|11.36|3|1656|6534771
it-bernezzo|IT12|Bernezzo|44.39|7.44|3|1656|6535841
it-rofrano|IT04|Rofrano|40.21|15.43|3|1655|3169089
it-maggiora|IT12|Maggiora|45.69|8.42|3|1655|6535445
it-san-giuseppe-le-prata-cotropagno|IT07|San Giuseppe le Prata-Cotropagno|41.68|13.4|3|1655|8949088
it-vicofertile|IT05|Vicofertile|44.79|10.26|3|1654|3164406
it-castelnuovo-berardenga|IT16|Castelnuovo Berardenga|43.35|11.5|3|1654|3179535
it-castel-chiodato|IT07|Castel Chiodato|42.06|12.7|3|1654|3179730
it-salizzole|IT20|Salizzole|45.24|11.1|3|1653|3168637
it-bassone|IT20|Bassone|45.45|10.89|3|1653|8604860
it-castel-giorgio|IT18|Castel Giorgio|42.71|11.98|3|1652|3179678
pl-trzebieszow|PL75|Trzebieszów|51.99|22.56|3|1651|756692
it-cesarolo|IT20|Cesarolo|45.72|13.02|3|1651|3178967
it-san-biagio-10|IT10|San Biagio|43.52|13.5|3|1651|8949089
pl-solec-nad-wisla|PL78|Solec Nad Wisłą|51.14|21.77|3|1650|758605
pl-grzegorzew|PL86|Grzegorzew|52.2|18.73|3|1650|3098173
it-monte-marenzo|IT09|Monte Marenzo|45.77|9.45|3|1650|3172844
it-montefalcone-di-val-fortore|IT04|Montefalcone di Val Fortore|41.32|15.01|3|1650|3172936
it-castiglione-messer-marino|IT01|Castiglione Messer Marino|41.87|14.45|3|1650|3179409
it-soverato-superiore|IT03|Soverato Superiore|38.69|16.53|3|1649|2523044
it-vellezzo-bellini|IT09|Vellezzo Bellini|45.27|9.1|3|1649|3164629
it-san-michele-dei-mucchietti|IT05|San Michele dei Mucchietti|44.51|10.75|3|1649|8949090
it-casola|IT04|Casola|41.1|14.38|3|1649|8949091
it-pagliare-01|IT01|Pagliare|42.64|13.95|3|1649|8949092
pl-chruszczobrod|PL83|Chruszczobród|50.41|19.33|3|1648|3101553
it-san-mauro-forte|IT02|San Mauro Forte|40.48|16.25|3|1648|3167981
it-cassano-spinola|IT12|Cassano Spinola|44.77|8.86|3|1648|3179793
it-palizzi-marina|IT03|Palizzi Marina|37.92|15.98|3|1647|2523911
it-marzano-di-nola|IT04|Marzano di Nola|40.9|14.58|3|1647|3173824
it-fiumana|IT05|Fiumana|44.14|11.99|3|1647|3176942
pl-rozprza|PL74|Rozprza|51.3|19.65|3|1646|3086861
it-volturino|IT13|Volturino|41.48|15.12|3|1645|3163954
it-sandigliano|IT12|Sandigliano|45.52|8.08|3|1645|3168435
it-falerna-scalo|IT03|Falerna Scalo|38.97|16.15|3|1645|9036373
it-pernocari-presinaci|IT03|Pernocari-Presinaci|38.61|16|3|1644|2523829
it-san-gabriele-mondonuovo|IT05|San Gabriele-Mondonuovo|44.67|11.58|3|1644|3168355
it-lido-degli-estensi|IT05|Lido degli Estensi|44.67|12.25|3|1644|3215568
it-ronchis|IT06|Ronchis|45.81|13|3|1643|3169014
it-settimo-20|IT20|Settimo|45.48|10.91|3|1642|3166578
it-san-fedele-superiore|IT09|San Fedele Superiore|45.97|9.07|3|1642|3168400
pl-drawsko|PL86|Drawsko|52.85|16.03|3|1640|3100142
pl-wola-uhruska|PL75|Wola Uhruska|51.32|23.63|3|1639|755118
it-squillace|IT03|Squillace|38.78|16.51|3|1639|2523010
pl-szemud|PL82|Szemud|54.49|18.22|3|1639|3083725
it-chiarano|IT20|Chiarano|45.73|12.57|3|1639|3178857
it-cannole|IT13|Cannole|40.17|18.36|3|1639|3180801
pl-ujazd-79|PL79|Ujazd|50.39|18.35|3|1638|3082855
it-gornate-olona|IT09|Gornate Olona|45.74|8.86|3|1638|6534455
it-gudo-visconti|IT09|Gudo Visconti|45.37|9|3|1638|6534941
pl-nowa-gora|PL77|Nowa Góra|50.17|19.59|3|1637|3090798
it-sant-elena|IT20|Sant'Elena|45.19|11.71|3|1637|3167345
it-san-venanzio|IT05|San Venanzio|44.75|11.44|3|1637|9036374
it-siusi|IT17|Siusi|46.54|11.56|3|1636|3166483
it-cadrezzate|IT09|Cadrezzate|45.8|8.64|3|1636|6535095
it-adrara-san-martino|IT09|Adrara San Martino|45.7|9.95|3|1636|6535155
it-gazzolo-volpino|IT20|Gazzolo-Volpino|45.38|11.31|3|1636|9036375
it-guiglia|IT05|Guiglia|44.42|10.96|3|1635|3175676
it-pieve-al-toppo|IT16|Pieve al Toppo|43.41|11.8|3|1635|3179894
pl-moryn|PL87|Moryń|52.86|14.39|3|1634|3091435
it-gadesco-pieve-delmona|IT09|Gadesco-Pieve Delmona|45.16|10.12|3|1634|6534556
it-sartano|IT03|Sartano|39.51|16.18|3|1633|2523220
pl-rudziniec|PL83|Rudziniec|50.35|18.41|3|1633|3086720
it-lumellogno|IT12|Lumellogno|45.41|8.59|3|1633|3174479
it-castiraga-vidardo|IT09|Castiraga Vidardo|45.26|9.4|3|1633|6534830
it-solignano-nuovo|IT05|Solignano Nuovo|44.53|10.93|3|1632|3166424
it-monteodorisio|IT01|Monteodorisio|42.08|14.65|3|1632|3172814
it-stigliano-20|IT20|Stigliano|45.52|12.04|3|1632|3219096
it-chiusa-di-san-michele|IT12|Chiusa di San Michele|45.1|7.33|3|1631|6535268
pl-lagow-84|PL84|Łagów|50.78|21.08|3|1630|766838
pl-krzywin|PL86|Krzywiń|51.96|16.82|3|1630|3094423
it-cureggio|IT12|Cureggio|45.67|8.46|3|1630|6535442
it-le-grazie|IT08|Le Grazie|44.07|9.83|3|1628|3174916
it-mele|IT08|Mele|44.45|8.75|3|1628|6535088
pl-dobre-78|PL78|Dobre|52.32|21.68|3|1627|773149
it-ovodda|IT14|Ovodda|40.1|9.16|3|1627|3171765
it-maenza|IT07|Maenza|41.52|13.18|3|1627|3174309
it-armeno|IT12|Armeno|45.82|8.45|3|1627|3182830
it-moschiano|IT04|Moschiano|40.87|14.66|3|1627|6535301
pl-zagrodno|PL72|Zagrodno|51.19|15.87|3|1626|3080895
it-san-fiorano|IT09|San Fiorano|45.14|9.72|3|1626|3168382
pl-wladyslawow|PL86|Władysławów|52.1|18.48|3|1625|3081760
it-policastro-bussentino|IT04|Policastro Bussentino|40.08|15.52|3|1625|3170386
it-casalvecchio-di-puglia|IT13|Casalvecchio di Puglia|41.59|15.11|3|1625|3180156
pl-skrwilno|PL73|Skrwilno|53.02|19.62|3|1624|3085709
it-sabbioneta|IT09|Sabbioneta|45|10.49|3|1624|3168752
it-porano|IT18|Porano|42.68|12.1|3|1624|3170166
it-acuto|IT07|Acuto|41.79|13.17|3|1624|3183488
it-moltrasio|IT09|Moltrasio|45.86|9.1|3|1624|6534427
it-laura|IT04|Laura|40.43|14.99|3|1624|8949093
it-sant-elia-a-pianisi|IT11|Sant'Elia a Pianisi|41.62|14.88|3|1623|3167338
it-borgo-podgora|IT07|Borgo Podgora|41.51|12.85|3|1623|3181769
it-bonarcado|IT14|Bonarcado|40.1|8.66|3|1623|3181899
pl-frydman|PL77|Frydman|49.45|20.23|3|1622|772467
pl-tyniec-maly|PL72|Tyniec Mały|51.02|16.92|3|1622|3082887
pl-cedynia|PL87|Cedynia|52.88|14.2|3|1622|3101918
it-capergnanica|IT09|Capergnanica|45.34|9.64|3|1622|3180722
it-case-campoli-panetta|IT07|Case Campoli-Panetta|41.67|13.47|3|1622|8949094
pl-lopuszka-wielka|PL80|Łopuszka Wielka|49.93|22.39|3|1621|765984
it-confienza|IT09|Confienza|45.33|8.56|3|1621|3178193
it-cerchio|IT01|Cerchio|42.06|13.6|3|1621|3179114
it-villa-poma|IT09|Villa Poma|45|11.11|3|1621|6535246
it-pontegradella|IT05|Pontegradella|44.84|11.66|3|1621|8949095
pl-zakrzewo|PL86|Zakrzewo|53.41|17.15|3|1620|3080830
pl-brudzew|PL86|Brudzew|52.1|18.6|3|1620|3102510
it-piedimonte|IT04|Piedimonte|41.19|13.9|3|1620|3170845
it-barasso|IT09|Barasso|45.84|8.76|3|1620|6534909
it-montesolaro|IT09|Montesolaro|45.72|9.12|3|1620|8949096
it-ghiaie|IT09|Ghiaie|45.68|9.58|3|1620|9035282
it-san-vito-sullo-ionio|IT03|San Vito Sullo Ionio|38.71|16.41|3|1619|2523237
pl-rudna|PL72|Rudna|51.51|16.26|3|1619|3086775
it-morcone|IT04|Morcone|41.34|14.67|3|1619|3172612
it-mezzolara|IT05|Mezzolara|44.59|11.56|3|1619|3173482
it-mese|IT09|Mese|46.3|9.38|3|1619|3173534
it-macere|IT07|Macere|41.75|12.86|3|1619|3174376
pl-krzeszow|PL77|Krzeszów|49.76|19.49|3|1618|3094495
it-cala-gonone|IT14|Cala Gonone|40.28|9.63|3|1618|3181250
it-quaderni|IT20|Quaderni|45.33|10.79|3|1618|8949097
it-gorgo-della-chiesa|IT20|Gorgo della Chiesa|45.79|12.56|3|1618|8949098
it-monterosso-calabro|IT03|Monterosso Calabro|38.72|16.29|3|1617|2524065
it-caselle-in-pittari|IT04|Caselle in Pittari|40.17|15.54|3|1617|3179913
it-castelceriolo|IT12|Castelceriolo|44.92|8.69|3|1617|8949099
it-anzano-del-parco|IT09|Anzano del Parco|45.77|9.2|3|1616|3183010
it-amaseno|IT07|Amaseno|41.47|13.33|3|1616|3183124
it-san-martino-20|IT20|San Martino|45.91|12.34|3|1616|8949100
it-girardi-bellavista-terrazze|IT07|Girardi-Bellavista-Terrazze|42.1|12.58|3|1616|8949101
it-montedoro|IT15|Montedoro|37.45|13.82|3|1614|2524071
it-sulzano|IT09|Sulzano|45.69|10.1|3|1614|3166033
it-samone|IT12|Samone|45.45|7.84|3|1614|3168580
it-fabro-scalo|IT18|Fabro Scalo|42.88|12.05|3|1614|9036376
it-nalles|IT17|Nalles|46.54|11.21|3|1613|3172400
it-pezzaze|IT09|Pezzaze|45.78|10.24|3|1613|6534743
it-venegazzu|IT20|Venegazzù|45.78|12.09|3|1613|8949102
it-sluderno|IT17|Sluderno|46.67|10.58|3|1611|3166474
it-moio-della-civitella-pellare|IT04|Moio della Civitella-Pellare|40.25|15.27|3|1611|3173306
it-maschito|IT02|Maschito|40.91|15.83|3|1611|3173805
it-coggiola|IT12|Coggiola|45.69|8.18|3|1611|3178489
it-cadegliano-viconago|IT09|Cadegliano-Viconago|45.96|8.84|3|1611|6534441
it-saletto-20|IT20|Saletto|45.47|11.86|3|1611|8949103
pl-lubniany|PL79|Łubniany|50.79|18|3|1610|3092899
it-struda|IT13|Strudà|40.32|18.28|3|1610|3166073
it-san-marcello-pistoiese|IT16|San Marcello Pistoiese|44.06|10.79|3|1610|3168093
it-summaga|IT20|Summaga|45.77|12.8|3|1610|3217978
it-san-pietro-in-vincoli|IT05|San Pietro In Vincoli|44.3|12.15|3|1609|3167814
it-tragliatella-campitello|IT07|Tragliatella Campitello|42.01|12.25|3|1608|3165332
it-terontola|IT16|Terontola|43.21|12.01|3|1608|3165767
it-sant-andrea-di-conza|IT04|Sant'Andrea di Conza|40.84|15.37|3|1608|3167482
it-palazzolo|IT15|Palazzolo|37.56|14.93|3|1608|8949104
it-vergnasco|IT12|Vergnasco|45.49|8.09|3|1608|8949105
pl-malanow|PL86|Malanów|51.95|18.39|3|1607|3092490
it-faleria|IT07|Faleria|42.23|12.45|3|1607|3177245
it-aglie|IT12|Agliè|45.37|7.77|3|1607|3183439
it-clivio|IT09|Clivio|45.86|8.93|3|1607|6534915
it-nunziata|IT15|Nunziata|37.76|15.17|3|1606|2523991
it-san-leucio-del-sannio-cavuoti|IT04|San Leucio del Sannio-Cavuoti|41.07|14.76|3|1606|3168157
it-monte-san-giacomo|IT04|Monte San Giacomo|40.34|15.54|3|1606|3172759
it-cerbaia|IT16|Cerbaia|43.69|11.13|3|1606|3179122
it-castelmauro|IT11|Castelmauro|41.83|14.71|3|1605|3179556
it-soiano|IT09|Soiano|45.53|10.51|3|1605|6534770
it-meina|IT12|Meina|45.79|8.54|3|1604|3173646
it-sambuca-pistoiese|IT16|Sambuca Pistoiese|44.1|11|3|1604|6534683
it-villanova-del-ghebbo-canton|IT20|Villanova del Ghebbo Canton|45.06|11.64|3|1604|9036377
it-pontecchio-polesine|IT20|Pontecchio Polesine|45.02|11.81|3|1603|3170289
it-mignanego|IT08|Mignanego|44.53|8.91|3|1603|3173441
it-bosco-marengo|IT12|Bosco Marengo|44.82|8.68|3|1603|3181685
pl-wola-debinska|PL77|Wola Dębińska|49.98|20.69|3|1602|755303
pl-rycerka-gorna|PL83|Rycerka Górna|49.44|19.02|3|1602|3086565
it-chiaramonti|IT14|Chiaramonti|40.75|8.82|3|1602|3178858
it-riscone|IT17|Riscone|46.78|11.95|3|1602|7601924
pl-debno-77|PL77|Dębno|49.97|20.72|3|1601|773341
it-selva-17|IT17|Selva|46.55|11.76|3|1601|3166784
it-folgaria|IT17|Folgaria|45.92|11.17|3|1601|3176857
pl-wojslawice|PL75|Wojsławice|50.92|23.55|3|1600|755369
pl-wasosz-81|PL81|Wąsosz|53.52|22.32|3|1600|756106
pl-swietajno-85|PL85|Swiętajno|54|22.32|3|1600|757608
pl-rzasnik|PL78|Rząśnik|52.71|21.37|3|1600|759802
pl-osieczany|PL77|Osieczany|49.84|19.98|3|1600|763013
pl-nowosielce|PL80|Nowosielce|50.06|22.41|3|1600|763586
pl-niedzica|PL77|Niedzica|49.41|20.3|3|1600|763992
pl-mokobody|PL78|Mokobody|52.27|22.11|3|1600|764486
pl-markuszow|PL75|Markuszów|51.37|22.26|3|1600|765177
pl-makow|PL74|Maków|51.95|20.05|3|1600|765442
pl-lipnik|PL77|Lipnik|49.79|20.08|3|1600|766197
pl-dydnia|PL80|Dydnia|49.69|22.17|3|1600|772793
pl-czarna-80|PL80|Czarna|50.11|22.18|3|1600|773965
pl-skawinki|PL77|Skawinki|49.82|19.71|3|1600|3085805
pl-secemin|PL84|Secemin|50.77|19.84|3|1600|3086192
pl-rzozow|PL77|Rzozów|49.95|19.8|3|1600|3086398
pl-raclawice-slaskie|PL79|Racławice Śląskie|50.31|17.78|3|1600|3087573
pl-raciazek|PL73|Raciążek|52.86|18.81|3|1600|3087589
pl-przemet|PL86|Przemęt|52.01|16.3|3|1600|3087956
pl-pisarzowice-72|PL72|Pisarzowice|51.14|15.23|3|1600|3088927
pl-michalowice-77|PL77|Michałowice|50.16|19.98|3|1600|3092044
pl-losiow|PL79|Łosiów|50.79|17.57|3|1600|3093081
pl-kraszewice|PL86|Kraszewice|51.52|18.22|3|1600|3094746
pl-gruta|PL73|Gruta|53.45|18.96|3|1600|3098204
pl-gronowo-elblaskie|PL85|Gronowo Elbląskie|54.09|19.31|3|1600|3098240
pl-dlugomilowice|PL79|Długomiłowice|50.28|18.15|3|1600|3100429
pl-bozkow|PL72|Bożków|50.51|16.58|3|1600|3102704
it-taurano|IT04|Taurano|40.88|14.63|3|1600|3165901
it-san-germano-vercellese|IT12|San Germano Vercellese|45.35|8.25|3|1600|3168339
it-licusati|IT04|Licusati|40.05|15.36|3|1600|3174751
pl-brody-parcele|PL78|Brody-Parcele|52.48|20.75|3|1600|7522516
pl-przeclaw-80|PL80|Przecław|50.19|21.48|3|1599|761210
it-pettinengo|IT12|Pettinengo|45.61|8.1|3|1599|3171081
it-bagnarola-05|IT05|Bagnarola|44.16|12.34|3|1599|3215156
it-reano|IT12|Reano|45.05|7.43|3|1598|3169543
it-san-nicola|IT14|San Nicola|40.61|8.99|3|1598|8949106
it-selva|IT01|Selva|42.11|14.34|3|1597|8949107
it-san-martino-dall-argine|IT09|San Martino Dall'Argine|45.1|10.52|3|1595|3168027
it-madonna-dell-acqua|IT16|Madonna dell'Acqua|43.74|10.38|3|1595|3174341
it-bomarzo|IT07|Bomarzo|42.48|12.25|3|1595|3181909
it-caslino-d-erba|IT09|Caslino d'Erba|45.84|9.23|3|1595|6534416
it-corsanico-bargecchia|IT16|Corsanico-Bargecchia|43.91|10.31|3|1595|8581483
pl-pokrowka|PL75|Pokrówka|51.09|23.46|3|1594|761671
it-ciano|IT20|Ciano|45.82|12.05|3|1594|3218751
it-saponara-marittima|IT15|Saponara Marittima|38.23|15.43|3|1594|9036378
it-vallermosa|IT14|Vallermosa|39.36|8.8|3|1593|2522798
it-saletto|IT20|Saletto|45.23|11.54|3|1592|3168665
it-cologna-caraverio|IT09|Cologna-Caraverio|45.76|9.35|3|1592|8949108
it-furtei|IT14|Furtei|39.56|8.95|3|1590|2524692
it-villata|IT12|Villata|45.39|8.43|3|1590|3164125
pl-zarzecze-80|PL80|Zarzecze|49.99|22.54|3|1589|753762
pl-rzeczyca|PL74|Rzeczyca|51.6|20.29|3|1589|759779
pl-wilkowice-86|PL86|Wilkowice|51.89|16.53|3|1589|3081940
pl-laczany|PL77|Łączany|49.98|19.58|3|1589|3094035
pl-miedzna|PL83|Miedźna|49.98|19.05|3|1588|3091999
it-seren-del-grappa|IT20|Seren del Grappa|46|11.86|3|1588|3166710
it-poggetto|IT16|Poggetto|43.83|11.04|3|1588|8605024
it-caira|IT07|Caira|41.53|13.82|3|1586|3181261
it-pratissolo|IT05|Pratissolo|44.6|10.67|3|1586|8949109
pl-chroscina-79|PL79|Chrościna|50.67|17.82|3|1585|3101587
it-fiesse|IT09|Fiesse|45.23|10.32|3|1585|3177018
it-aprica|IT09|Aprica|46.15|10.15|3|1585|3182961
it-san-fedele-lusignano|IT08|San Fedele-Lusignano|44.05|8.18|3|1585|8949110
it-premenugo|IT09|Premenugo|45.47|9.38|3|1585|8949111
it-montecarotto|IT10|Montecarotto|43.53|13.07|3|1584|3173007
it-milis|IT14|Milis|40.05|8.64|3|1584|3173413
it-rocca-san-casciano|IT05|Rocca San Casciano|44.06|11.84|3|1583|3169140
pl-babice|PL77|Babice|50.06|19.2|3|1582|3104019
it-surano|IT13|Surano|40.03|18.35|3|1582|3166022
it-scarlino-scalo|IT16|Scarlino Scalo|42.94|10.84|3|1582|8643874
it-arbia|IT16|Arbia|43.29|11.41|3|1582|9036379
it-morro-d-alba|IT10|Morro d'Alba|43.6|13.21|3|1581|3172570
it-san-martino-in-trignano|IT18|San Martino in Trignano|42.74|12.67|3|1581|8949112
pl-chmielno|PL82|Chmielno|54.33|18.1|3|1580|3101734
it-piandimeleto|IT10|Piandimeleto|43.72|12.41|3|1580|3171001
it-godo|IT05|Godo|44.39|12.07|3|1579|3176018
pl-brzozie|PL73|Brzozie|53.33|19.6|3|1578|3102316
it-prato-sesia|IT12|Prato Sesia|45.65|8.37|3|1578|3169897
pl-murow|PL79|Murów|50.86|17.95|3|1577|3091294
pl-morawica|PL84|Morawica|50.75|20.62|3|1576|764414
it-rosciano|IT10|Rosciano|43.82|13|3|1576|3168948
it-cornaiano|IT17|Cornaiano|46.46|11.28|3|1576|3178078
it-progetto-case-bazzano|IT01|Progetto Case Bazzano|42.34|13.44|3|1575|3182261
it-marsico-nuovo|IT02|Marsico Nuovo|40.42|15.73|3|1574|3173864
it-abbazia|IT09|Abbazia|45.75|9.84|3|1574|8949114
it-belvedere-piano-tavola|IT15|Belvedere-Piano Tavola|37.53|14.99|3|1574|8949115
it-ruoti|IT02|Ruoti|40.72|15.68|3|1572|3168791
it-montepulciano-stazione|IT16|Montepulciano Stazione|43.14|11.86|3|1572|3172792
it-farnese|IT07|Farnese|42.55|11.73|3|1572|3177190
pl-kostomloty-pierwsze|PL84|Kostomłoty Pierwsze|50.92|20.59|3|1571|767982
it-cerfignano|IT13|Cerfignano|40.06|18.44|3|1570|3179084
it-calvanico|IT04|Calvanico|40.78|14.83|3|1570|3181160
it-santa-maria-navarrese|IT14|Santa Maria Navarrese|39.99|9.68|3|1569|2592654
it-zambana|IT17|Zambana|46.15|11.1|3|1569|3163930
it-scano-di-montiferro|IT14|Scano di Montiferro|40.22|8.59|3|1569|3166976
it-sant-omero|IT01|Sant'Omero|42.79|13.79|3|1569|3167281
it-pistrino|IT18|Pistrino|43.51|12.15|3|1569|3170619
it-montesano-sulla-marcellana|IT04|Montesano sulla Marcellana|40.28|15.7|3|1569|3172753
it-cinzano|IT12|Cinzano|44.69|7.92|3|1569|8949116
it-manzolino|IT05|Manzolino|44.6|11.1|3|1569|8949117
it-zeccone|IT09|Zeccone|45.26|9.2|3|1568|6534606
it-piane-di-montegiorgio|IT10|Piane di Montegiorgio|43.12|13.57|3|1568|9036380
it-auletta|IT04|Auletta|40.56|15.42|3|1567|3182687
pl-rzeczenica|PL82|Rzeczenica|53.76|17.11|3|1566|3086469
it-pietrelcina|IT04|Pietrelcina|41.2|14.84|3|1566|3170771
it-rovere-della-luna|IT17|Roverè della Luna|46.25|11.17|3|1565|3168860
it-angiari|IT20|Angiari|45.22|11.28|3|1565|6534652
pl-stawiszyn|PL86|Stawiszyn|51.92|18.11|3|1564|3084717
it-fraviano|IT17|Fraviano|46.3|10.69|3|1564|8949118
pl-rogalinek|PL86|Rogalinek|52.25|16.9|3|1563|3087126
it-valera-fratta|IT09|Valera Fratta|45.26|9.34|3|1563|6535373
it-baraggia|IT09|Baraggia|45.86|8.91|3|1563|8949119
it-jolanda-di-savoia|IT05|Jolanda di Savoia|44.88|11.98|3|1562|3175488
it-fanzolo|IT20|Fanzolo|45.71|11.99|3|1562|3177213
it-bibano|IT20|Bibano|45.91|12.43|3|1561|3182064
pl-niwiska|PL80|Niwiska|50.22|21.63|3|1560|763823
it-cappelletta|IT09|Cappelletta|45.11|10.78|3|1560|3175351
pl-wisznice|PL75|Wisznice|51.79|23.21|3|1559|755551
it-giba|IT14|Giba|39.07|8.64|3|1559|2524617
it-acquaro|IT03|Acquaro|38.56|16.19|3|1559|2525776
pl-radostowice|PL83|Radostowice|50|18.88|3|1559|3087485
it-albiano-d-ivrea|IT12|Albiano d'Ivrea|45.43|7.95|3|1559|3183322
it-cavoni-ginestreto|IT03|Cavoni-Ginestreto|39.45|16.26|3|1558|8949120
pl-jastrzebia|PL77|Jastrzębia|49.8|20.88|3|1557|770271
pl-czermin|PL80|Czermin|50.34|21.33|3|1557|773797
it-lattarico|IT03|Lattarico|39.45|16.13|3|1557|2524431
it-sassa|IT01|Sassa|42.35|13.3|3|1557|3167101
it-salitto-valle|IT04|Salitto-Valle|40.67|15.02|3|1557|3168640
it-dolceacqua|IT08|Dolceacqua|43.85|7.62|3|1556|3177551
it-piangaiano|IT09|Piangaiano|45.79|9.99|3|1556|8949121
it-pulce|IT05|Pulce|44.45|11.41|3|1556|8949122
it-cetraro|IT03|Cetraro|39.52|15.94|3|1555|2525012
pl-pewel-slemienska|PL83|Pewel Ślemieńska|49.69|19.33|3|1555|3089256
it-trecenta|IT20|Trecenta|45.03|11.46|3|1555|3165273
it-rodigo|IT09|Rodigo|45.2|10.63|3|1555|3169093
it-postal|IT17|Postal|46.61|11.19|3|1555|3170040
it-codevigo|IT20|Codevigo|45.27|12.1|3|1555|3178507
it-cascia|IT18|Cascia|42.72|13.02|3|1555|3179980
it-tassullo|IT17|Tassullo|46.34|11.05|3|1554|3165904
it-palmariggi|IT13|Palmariggi|40.13|18.38|3|1554|3171570
it-diano-castello|IT08|Diano Castello|43.92|8.07|3|1554|3177597
it-zagarise|IT03|Zagarise|39|16.66|3|1553|2522692
it-castione-andevenno|IT09|Castione Andevenno|46.17|9.8|3|1553|6534486
it-san-pier-d-isonzo|IT06|San Pier d'Isonzo|45.84|13.47|3|1552|3167871
it-palata|IT11|Palata|41.89|14.79|3|1552|3171657
it-grosotto|IT09|Grosotto|46.28|10.26|3|1552|3175787
it-cautano|IT04|Cautano|41.15|14.64|3|1552|3179341
pl-stare-miasto|PL80|Stare Miasto|50.29|22.43|3|1551|758327
it-aprigliano|IT03|Aprigliano|39.24|16.34|3|1551|2524553
it-cazzano-sant-andrea|IT09|Cazzano Sant'Andrea|45.81|9.88|3|1551|3179247
pl-orzechowka|PL80|Orzechówka|49.73|21.95|3|1550|763051
pl-gac|PL80|Gać|50.03|22.36|3|1550|772455
it-porpetto|IT06|Porpetto|45.86|13.22|3|1550|3170136
it-bertinoro|IT05|Bertinoro|44.15|12.14|3|1550|3182133
it-castelletto-09|IT09|Castelletto|45.33|10.23|3|1550|8949123
it-villaguattera|IT20|Villaguattera|45.44|11.82|3|1550|8949124
it-la-botte|IT07|La Botte|41.98|12.77|3|1550|8949125
pl-dygowo|PL87|Dygowo|54.13|15.72|3|1549|3099966
pl-pewel-wielka|PL83|Pewel Wielka|49.67|19.37|3|1548|3089255
it-san-vito-20a|IT20|San Vito|46.46|12.21|3|1548|3167182
it-puos-d-alpago|IT20|Puos d'Alpago|46.14|12.36|3|1547|3169750
it-pare|IT09|Parè|45.81|9.01|3|1547|6534445
it-vilminore-di-scalve|IT09|Vilminore di Scalve|46|10.09|3|1547|6534521
it-niviano|IT05|Niviano|44.94|9.63|3|1547|8949126
it-strada|IT10|Strada|43.4|13.22|3|1547|8949127
it-parenti|IT03|Parenti|39.16|16.41|3|1546|2523877
it-san-lorenzo-isontino|IT06|San Lorenzo Isontino|45.93|13.53|3|1546|3217361
it-vambolieri|IT15|Vambolieri|37.57|15.16|3|1546|6690966
pl-stopnica|PL84|Stopnica|50.44|20.94|3|1545|758116
it-castelrotto|IT17|Castelrotto|46.57|11.56|3|1545|3179493
it-mandrogne|IT12|Mandrogne|44.86|8.75|3|1545|8949128
it-roccamena|IT15|Roccamena|37.84|13.16|3|1544|2523600
pl-ochla|PL76|Ochla|51.88|15.47|3|1544|3090357
it-telti|IT14|Telti|40.88|9.35|3|1544|3165835
it-tarzo|IT20|Tarzo|45.98|12.23|3|1544|3165910
it-forano|IT07|Forano|42.3|12.59|3|1544|3176772
it-coredo|IT17|Coredo|46.35|11.09|3|1544|3178108
it-sant-anna-arresi|IT14|Sant'Anna Arresi|39.01|8.64|3|1543|2523298
pl-nowe-miasto-nad-warta|PL86|Nowe Miasto nad Wartą|52.09|17.41|3|1543|3090612
it-san-vito-20|IT20|San Vito|45.76|11.92|3|1543|3167193
it-sarego|IT20|Sarego|45.41|11.4|3|1543|6535014
pl-zglobien|PL80|Zgłobień|50.01|21.85|2|1542|753319
it-percoto|IT06|Percoto|45.97|13.32|2|1542|3171223
it-gallese|IT07|Gallese|42.37|12.4|2|1542|3176384
it-marudo|IT09|Marudo|45.25|9.38|2|1542|6535714
it-catena|IT16|Catena|43.84|11.02|2|1542|8605025
pl-wierzchowo|PL87|Wierzchowo|53.46|16.1|2|1541|3082110
pl-bestwinka|PL83|Bestwinka|49.93|19.07|2|1541|3103655
it-bigolino|IT20|Bigolino|45.87|12.02|2|1541|3182032
pl-raclawice|PL77|Racławice|50.19|19.68|2|1540|3087576
pl-gidle|PL74|Gidle|50.96|19.47|2|1540|3099391
it-erbe|IT20|Erbè|45.24|10.97|2|1540|3177370
it-bellavista|IT16|Bellavista|43.44|11.16|2|1540|8949129
pl-paprotnia|PL78|Paprotnia|52.21|20.42|2|1539|762664
pl-gorzyca|PL76|Górzyca|52.49|14.66|2|1539|3098712
it-fossalunga|IT20|Fossalunga|45.69|12.05|2|1539|3176641
it-casanova|IT04|Casanova|41.19|13.96|2|1539|3180109
it-mirabello-sannitico|IT11|Mirabello Sannitico|41.52|14.67|2|1538|3173379
it-carifi-torello-priscoli|IT04|Carifi-Torello-Priscoli|40.79|14.73|2|1538|8949130
pl-wierzchucino|PL82|Wierzchucino|54.79|18|2|1536|3082101
it-sangiano|IT09|Sangiano|45.88|8.63|2|1536|6535112
it-arpino|IT07|Arpino|41.65|13.61|2|1535|3182807
pl-zakliczyn|PL77|Zakliczyn|49.86|20.81|2|1534|754092
it-valfabbrica|IT18|Valfabbrica|43.16|12.6|2|1534|3164915
it-vaglio-basilicata|IT02|Vaglio Basilicata|40.67|15.91|2|1534|3164978
it-santa-maria-della-versa|IT09|Santa Maria della Versa|44.99|9.3|2|1534|6534584
it-gradara|IT10|Gradara|43.94|12.77|2|1533|3175965
it-cigole|IT09|Cigole|45.31|10.19|2|1533|3178700
pl-ozarowice|PL83|Ożarowice|50.46|19.04|2|1532|3089590
it-orbetello-scalo|IT16|Orbetello Scalo|42.45|11.25|2|1532|9036381
it-venezzano|IT05|Venezzano|44.68|11.33|2|1531|3167540
it-san-jacopo-al-girone|IT16|San Jacopo al Girone|43.77|11.34|2|1531|8949131
it-torre-san-patrizio|IT10|Torre San Patrizio|43.18|13.61|2|1530|3165423
it-bleggio-superiore|IT17|Bleggio Superiore|46.02|10.84|2|1529|6534569
it-spinadesco|IT09|Spinadesco|45.15|9.93|2|1529|6534991
it-folzano|IT09|Folzano|45.5|10.21|2|1529|8949132
pl-maslow|PL84|Masłów|50.9|20.72|2|1528|765120
pl-marciszow|PL72|Marciszów|50.84|16.02|2|1528|3092322
it-san-giustino-valdarno|IT16|San Giustino Valdarno|43.55|11.7|2|1528|3168206
it-castelnuovo-di-val-di-cecina|IT16|Castelnuovo di Val di Cecina|43.21|10.9|2|1528|3179520
it-belforte-del-chienti|IT10|Belforte del Chienti|43.16|13.24|2|1528|3182238
pl-krzeszow-72|PL72|Krzeszów|50.73|16.07|2|1527|3094494
pl-dolsk|PL86|Dolsk|51.98|17.06|2|1527|3100231
it-masserano|IT12|Masserano|45.6|8.22|2|1527|3173746
it-granze|IT20|Granze|45.16|11.71|2|1527|3175884
it-san-mauro-castelverde|IT15|San Mauro Castelverde|37.91|14.19|2|1526|2523419
it-francenigo|IT20|Francenigo|45.91|12.5|2|1526|3218591
it-soveria-simeri|IT03|Soveria Simeri|38.95|16.68|2|1525|2523042
it-scalenghe|IT12|Scalenghe|44.89|7.49|2|1525|3167000
it-pago-del-vallo-di-lauro|IT04|Pago del Vallo di Lauro|40.9|14.61|2|1525|6535639
pl-lutoryz|PL80|Lutoryż|49.97|21.91|2|1524|765683
pl-leczyce|PL82|Łęczyce|54.59|17.86|2|1524|3093478
it-silvano-d-orba|IT12|Silvano d'Orba|44.69|8.67|2|1524|3166522
it-milano-marittima|IT05|Milano Marittima|44.27|12.35|2|1524|3173428
it-ravello|IT04|Ravello|40.65|14.61|2|1523|3169562
it-civitella-di-romagna|IT05|Civitella di Romagna|44.01|11.94|2|1523|3178572
pl-kostomloty-drugie|PL84|Kostomłoty Drugie|50.93|20.57|2|1522|767983
it-ceresara|IT09|Ceresara|45.26|10.57|2|1522|3179098
it-cavazzona|IT05|Cavazzona|44.57|11.12|2|1522|8949134
it-villanova-10|IT10|Villanova|43.74|12.94|2|1521|8949135
it-via-lippia|IT18|Via Lippia|43.09|12.48|2|1521|8949136
it-torre-colonna-sperone|IT15|Torre Colonna-Sperone|38.03|13.57|2|1521|8949137
pl-ulanow|PL80|Ulanów|50.49|22.26|2|1520|756377
it-arrone|IT18|Arrone|42.58|12.77|2|1520|3182798
it-barbiano|IT17|Barbiano|46.6|11.52|2|1520|6534774
pl-bystra-77a|PL77|Bystra|49.66|21.09|2|1519|774711
pl-harbutowice|PL77|Harbutowice|49.81|19.78|2|1519|3098039
it-vinci|IT16|Vinci|43.78|10.92|2|1519|3164074
it-paolisi|IT04|Paolisi|41.04|14.58|2|1519|3171495
it-alano-di-piave|IT20|Alano di Piave|45.91|11.91|2|1518|6535015
it-nuovo-centro-urbano-poggioreale|IT15|Nuovo Centro Urbano Poggioreale|37.76|13.04|2|1517|2523747
pl-bakow|PL83|Bąków|49.89|18.71|2|1517|3103926
it-montappone|IT10|Montappone|43.14|13.47|2|1516|3173066
pl-bolechowice|PL77|Bolechowice|50.15|19.79|2|1515|3102999
it-narzole|IT12|Narzole|44.59|7.87|2|1515|3172375
it-la-forma|IT07|La Forma|41.83|13.09|2|1515|8949138
it-longi|IT15|Longi|38.03|14.75|2|1514|2524369
pl-wegrzce-wielkie|PL77|Węgrzce Wielkie|50.01|20.11|2|1513|756045
it-sesto-imolese|IT05|Sesto Imolese|44.46|11.73|2|1513|3166600
it-campanarello|IT04|Campanarello|41.05|14.91|2|1513|3181047
it-sant-alfio|IT15|Sant'Alfio|37.74|15.14|2|1512|2523338
it-caggiano|IT04|Caggiano|40.56|15.5|2|1512|3181278
it-santa-maria-del-cedro|IT03|Santa Maria del Cedro|39.75|15.84|2|1512|6535313
it-mergozzo|IT12|Mergozzo|45.96|8.45|2|1511|3173548
it-calliano|IT17|Calliano|45.93|11.1|2|1510|3181181
it-bovolenta|IT20|Bovolenta|45.27|11.94|2|1510|3181639
pl-rekowo-dolne|PL82|Rekowo Dolne|54.63|18.36|2|1509|3087223
pl-lopuszna|PL77|Łopuszna|49.47|20.13|2|1508|765983
pl-puncow|PL83|Puńców|49.72|18.66|2|1508|3087675
it-ripacandida|IT02|Ripacandida|40.91|15.73|2|1508|3169314
it-borgo-a-mozzano|IT16|Borgo a Mozzano|43.98|10.54|2|1508|3181815
it-ronco|IT09|Ronco|45.6|10.14|2|1508|8949139
it-campocavallo|IT10|Campocavallo|43.46|13.5|2|1508|8949140
it-ponticino|IT16|Ponticino|43.48|11.72|2|1507|3170200
it-broccostella|IT07|Broccostella|41.7|13.64|2|1507|6534717
it-camnago-boscone|IT09|Camnago-Boscone|45.8|8.98|2|1507|8949141
pl-czarna-gora|PL77|Czarna Góra|49.38|20.13|2|1506|773935
it-fara-san-martino|IT01|Fara San Martino|42.09|14.21|2|1506|3177202
it-avigliano-umbro|IT18|Avigliano Umbro|42.65|12.43|2|1506|3182632
it-cadelbosco-di-sotto|IT05|Cadelbosco di Sotto|44.8|10.62|2|1505|3181310
it-torrevecchia-pia|IT09|Torrevecchia Pia|45.28|9.3|2|1505|6535221
it-paularo|IT06|Paularo|46.53|13.12|2|1504|3171372
it-cimadolmo|IT20|Cimadolmo|45.79|12.37|2|1504|3178693
it-chieuti|IT13|Chieuti|41.84|15.17|2|1504|3178794
it-candia-lomellina|IT09|Candia Lomellina|45.18|8.6|2|1504|3180867
it-san-pietro-belvedere|IT16|San Pietro Belvedere|43.57|10.67|2|1504|8949142
it-depressa|IT13|Depressa|39.96|18.36|2|1503|2524859
it-bucciano|IT04|Bucciano|41.08|14.57|2|1503|3181460
it-piane|IT10|Piane|43.1|13.5|2|1503|8949143
it-capitignano|IT04|Capitignano|40.72|14.9|2|1502|6534800
it-prato-di-coppola|IT07|Prato di Coppola|41.42|12.88|2|1501|8949144
pl-zegocina|PL77|Żegocina|49.81|20.42|2|1500|753420
pl-zamch|PL75|Zamch|50.32|23.03|2|1500|753885
pl-wolka-podlesna|PL80|Wólka Podleśna|50.12|22.11|2|1500|754886
pl-wolka-pelkinska|PL80|Wólka Pełkińska|50.1|22.62|2|1500|754897
pl-sniadowo|PL81|Śniadowo|53.04|21.99|2|1500|758746
pl-slupno|PL78|Słupno|52.38|21.16|2|1500|758850
pl-rzeczyca-75|PL75|Rzeczyca|51.96|22.75|2|1500|759778
pl-policzna|PL78|Policzna|51.46|21.63|2|1500|761607
pl-ostrow-80|PL80|Ostrów|50.1|21.59|2|1500|762901
pl-leki-dolne|PL80|Łęki Dolne|49.97|21.25|2|1500|766523
pl-kramarzowka|PL80|Kramarzówka|49.86|22.5|2|1500|767685
pl-konieczkowa|PL80|Konieczkowa|49.84|21.93|2|1500|768267
pl-jonkowo|PL85|Jonkowo|53.83|20.31|2|1500|770025
pl-jablonna-lacka|PL78|Jabłonna Lacka|52.48|22.44|2|1500|770705
pl-handzlowka|PL80|Handzlówka|50|22.22|2|1500|771141
pl-grudusk|PL78|Grudusk|53.06|20.62|2|1500|771343
pl-gorno-84|PL84|Górno|50.85|20.83|2|1500|771788
pl-gluchow|PL80|Głuchów|50.08|22.27|2|1500|772069
pl-debno-80|PL80|Dębno|50.2|22.52|2|1500|773340
pl-chodel|PL75|Chodel|51.11|22.13|2|1500|774472
pl-bocki|PL81|Boćki|52.65|23.04|2|1500|775754
pl-bialaczow|PL74|Białaczów|51.3|20.3|2|1500|776184
pl-banie-mazurskie|PL85|Banie Mazurskie|54.25|22.04|2|1500|776441
pl-zebowice|PL79|Zębowice|50.76|18.34|2|1500|3080380
pl-wysoka-77|PL77|Wysoka|49.91|19.6|2|1500|3081138
pl-tuplice|PL76|Tuplice|51.68|14.83|2|1500|3083004
pl-swinice-warckie|PL74|Świnice Warckie|52.04|18.92|2|1500|3083964
pl-suleczyno|PL82|Sulęczyno|54.23|17.77|2|1500|3084234
pl-stare-miasto-86|PL86|Stare Miasto|52.18|18.21|2|1500|3084870
pl-slesin-73|PL73|Ślesin|53.17|17.7|2|1500|3085577
pl-rusiec|PL74|Rusiec|51.32|18.99|2|1500|3086654
pl-rogow-74|PL74|Rogów|51.82|19.89|2|1500|3087109
pl-mokrsko|PL74|Mokrsko|51.18|18.49|2|1500|3091493
pl-lutomiersk|PL74|Lutomiersk|51.75|19.21|2|1500|3092657
pl-krzywaczka|PL77|Krzywaczka|49.89|19.83|2|1500|3094442
pl-kikol|PL73|Kikół|52.91|19.12|2|1500|3096220
pl-jasienica-77|PL77|Jasienica|49.82|19.84|2|1500|3097471
pl-grebocice|PL72|Grębocice|51.6|16.17|2|1500|3098380
pl-gaworzyce|PL72|Gaworzyce|51.63|15.88|2|1500|3099445
pl-dmosin|PL74|Dmosin|51.92|19.76|2|1500|3100403
pl-ciechow|PL72|Ciechów|51.13|16.57|2|1500|3101420
pl-chmielowice|PL79|Chmielowice|50.65|17.87|2|1500|3101639
pl-boleslawiec-74|PL74|Bolesławiec|51.2|18.19|2|1500|3102988
pl-baranow-86|PL86|Baranów|51.26|18|2|1500|3103877
pl-babiak|PL86|Babiak|52.35|18.67|2|1500|3104022
it-marano-ticino|IT12|Marano Ticino|45.63|8.63|2|1500|3174015
it-fanna|IT06|Fanna|46.18|12.75|2|1500|3177221
it-valfenera|IT12|Valfenera|44.9|7.96|2|1499|3164914
it-annicco|IT09|Annicco|45.24|9.88|2|1499|3183053
it-grimaldi|IT03|Grimaldi|39.14|16.24|2|1498|2524566
it-maser|IT20|Maser|45.81|11.98|2|1498|3173802
it-crone|IT09|Crone|45.74|10.48|2|1498|3177757
it-arsoli|IT07|Arsoli|42.04|13.02|2|1497|3182787
it-san-giorgio-04|IT04|San Giorgio|41.27|14.31|2|1496|3168317
it-tula|IT14|Tula|40.73|8.98|2|1495|3165115
it-strevi|IT12|Strevi|44.7|8.52|2|1495|3166097
it-seminara|IT03|Seminara|38.34|15.87|2|1494|2523162
it-canaro|IT20|Canaro|44.93|11.68|2|1494|3180886
it-condino|IT17|Condino|45.88|10.59|2|1492|3178199
it-albiano|IT17|Albiano|46.14|11.19|2|1492|3183323
it-ulassai|IT14|Ulassai|39.81|9.5|2|1491|2522832
it-trentinara|IT04|Trentinara|40.4|15.12|2|1491|3165245
it-megliadino-san-vitale|IT20|Megliadino San Vitale|45.2|11.52|2|1488|3173650
it-albanella|IT04|Albanella|40.48|15.11|2|1488|3183362
it-sant-angelo-di-brolo|IT15|Sant'Angelo di Brolo|38.12|14.88|2|1486|2523307
pl-cisek|PL79|Cisek|50.28|18.2|2|1485|3101294
it-sgurgola|IT07|Sgurgola|41.67|13.15|2|1485|3166562
it-forno-di-zoldo|IT20|Forno di Zoldo|46.35|12.18|2|1485|3176684
it-cremosano|IT09|Cremosano|45.39|9.64|2|1485|6535232
it-nova-ponente|IT17|Nova Ponente|46.41|11.43|2|1483|3172190
it-bruzolo|IT12|Bruzolo|45.14|7.19|2|1483|6535387
it-viddalba|IT14|Viddalba|40.91|8.89|2|1483|6535671
it-fara-vicentino|IT20|Fara Vicentino|45.74|11.55|2|1482|3177201
it-corio|IT12|Corio|45.31|7.53|2|1482|3178093
it-villapiana|IT03|Villapiana|39.85|16.46|2|1480|2522736
it-sant-albano-stura|IT12|Sant'Albano Stura|44.51|7.72|2|1480|3167625
it-nova-levante|IT17|Nova Levante|46.43|11.54|2|1480|3172192
it-montefalcone-nel-sannio|IT11|Montefalcone nel Sannio|41.87|14.64|2|1480|3172937
it-santo-stefano-lodigiano|IT09|Santo Stefano Lodigiano|45.12|9.74|2|1480|6535720
it-roccasecca|IT07|Roccasecca|41.55|13.67|2|1479|3169135
it-lula|IT14|Lula|40.47|9.49|2|1479|3174482
it-morsano|IT06|Morsano|45.86|12.93|2|1478|3172561
it-mezzano-17|IT17|Mezzano|46.15|11.81|2|1478|3173500
it-santa-cristina-valgardena|IT17|Santa Cristina Valgardena|46.56|11.73|2|1477|3167680
it-verrua-savoia|IT12|Verrua Savoia|45.16|8.09|2|1477|6534335
it-preseglie|IT09|Preseglie|45.67|10.4|2|1477|6534744
it-brandico|IT09|Brandico|45.45|10.05|2|1476|6535188
it-gualtieri-sicamino|IT15|Gualtieri Sicaminò|38.16|15.32|2|1475|6535322
it-bocchigliero|IT03|Bocchigliero|39.42|16.75|2|1474|2525540
it-polcenigo|IT06|Polcenigo|46.04|12.5|2|1474|3170404
it-san-germano-chisone|IT12|San Germano Chisone|44.9|7.24|2|1474|6535280
it-saponara|IT15|Saponara|38.19|15.43|2|1473|2523234
it-patu|IT13|Patù|39.84|18.34|2|1473|2523862
pl-szczaniec|PL76|Szczaniec|52.27|15.68|2|1473|3083847
it-ro|IT05|Ro|44.95|11.76|2|1473|3169220
it-pognano|IT09|Pognano|45.59|9.64|2|1471|6534504
it-coassolo-torinese|IT12|Coassolo Torinese|45.3|7.46|2|1470|6534296
it-cuvio|IT09|Cuvio|45.9|8.73|2|1470|6535102
pl-baligrod|PL80|Baligród|49.33|22.29|2|1468|776458
it-rotondella|IT02|Rotondella|40.17|16.52|2|1467|3168895
it-crevacuore|IT12|Crevacuore|45.69|8.24|2|1467|3177815
it-busano|IT12|Busano|45.33|7.66|2|1467|3181381
it-casalmorano|IT09|Casalmorano|45.29|9.9|2|1466|3180175
pl-suchan|PL87|Suchań|53.28|15.33|2|1465|3084289
it-colle-brianza|IT09|Colle Brianza|45.76|9.36|2|1464|6534827
it-san-pietro-apostolo|IT03|San Pietro Apostolo|39|16.47|2|1463|2523388
it-san-chirico-nuovo|IT02|San Chirico Nuovo|40.68|16.08|2|1463|3168480
it-lozzo-di-cadore|IT20|Lozzo di Cadore|46.49|12.44|2|1463|3174538
it-valganna|IT09|Valganna|45.9|8.82|2|1462|3164911
it-sant-antonio-09|IT09|Sant'Antonio|46.46|10.42|2|1462|3167404
it-pozza-di-fassa|IT17|Pozza di Fassa|46.43|11.69|2|1462|3170013
pl-krzczonow-75|PL75|Krzczonów|51.01|22.71|2|1462|7536163
it-acquafredda|IT09|Acquafredda|45.31|10.41|2|1461|3183525
it-mombercelli|IT12|Mombercelli|44.82|8.29|2|1461|6534330
it-portalbera|IT09|Portalbera|45.1|9.32|2|1460|3170127
it-gallio|IT20|Gallio|45.89|11.53|2|1460|3176367
it-cascinette-d-ivrea|IT12|Cascinette d'Ivrea|45.48|7.91|2|1460|3179958
it-roccabruna|IT12|Roccabruna|44.47|7.34|2|1460|6534370
it-vignolo|IT12|Vignolo|44.36|7.47|2|1459|3164334
it-monte-san-vito|IT10|Monte San Vito|43.6|13.27|2|1459|3172741
pl-fajslawice|PL75|Fajsławice|51.1|22.96|2|1457|772584
it-cropani|IT03|Cropani|38.97|16.78|2|1456|2524883
it-macerata-feltria|IT10|Macerata Feltria|43.8|12.44|2|1456|3174377
pl-skolyszyn|PL80|Skołyszyn|49.75|21.34|2|1455|759092
it-luson|IT17|Luson|46.75|11.76|2|1455|3174425
it-montalbano-elicona|IT15|Montalbano Elicona|38.02|15.01|2|1454|2524079
it-montecosaro|IT10|Montecosaro|43.32|13.64|2|1453|3172961
it-sagliano-micca|IT12|Sagliano Micca|45.63|8.04|2|1453|6535338
it-caraffa-di-catanzaro|IT03|Caraffa di Catanzaro|38.88|16.49|2|1452|2525369
it-agazzano|IT05|Agazzano|44.95|9.52|2|1452|3183450
it-gruaro-bagnara|IT20|Gruaro-Bagnara|45.84|12.85|2|1452|3217969
it-figliaro|IT09|Figliaro|45.78|8.94|2|1452|8949169
it-pocenia|IT06|Pocenia|45.84|13.1|2|1451|3170546
it-frosolone|IT11|Frosolone|41.6|14.45|2|1451|3176512
pl-dobra-86|PL86|Dobra|51.92|18.62|2|1450|3100366
it-monguelfo|IT17|Monguelfo|46.76|12.11|2|1450|3173140
it-vaie|IT12|Vaie|45.1|7.29|2|1450|6535822
it-scurcola-marsicana|IT01|Scurcola Marsicana|42.06|13.34|2|1449|3166856
it-polpenazze-del-garda|IT09|Polpenazze del Garda|45.55|10.5|2|1449|6534557
it-colzate|IT09|Colzate|45.82|9.86|2|1449|6534961
it-lentiai|IT20|Lentiai|46.05|12.02|2|1448|3174885
it-san-mango-d-aquino|IT03|San Mango d'Aquino|39.06|16.19|2|1447|2523432
it-scansano|IT16|Scansano|42.69|11.33|2|1447|3166975
it-grumello-cremonese|IT09|Grumello Cremonese|45.19|9.86|2|1447|3175753
it-san-secondo-di-pinerolo|IT12|San Secondo di Pinerolo|44.87|7.3|2|1447|6535818
it-san-vigilio-17|IT17|San Vigilio|46.7|11.93|2|1446|8643247
it-san-pietro-al-natisone|IT06|San Pietro al Natisone|46.11|13.48|2|1445|3167837
it-carpegna|IT10|Carpegna|43.78|12.34|2|1445|3180455
it-lessolo|IT12|Lessolo|45.48|7.82|2|1443|3174827
it-gargazzone|IT17|Gargazzone|46.58|11.2|2|1441|3176305
it-mesenzana|IT09|Mesenzana|45.95|8.76|2|1441|6534400
it-zelo-surrigone|IT09|Zelo Surrigone|45.39|8.99|2|1441|6535154
it-carasco|IT08|Carasco|44.35|9.35|2|1439|3180583
it-rodi|IT15|Rodì|38.11|15.17|2|1436|2523592
it-pontedassio|IT08|Pontedassio|43.94|8.01|2|1436|3170282
it-andretta-mattinella|IT04|Andretta-Mattinella|40.94|15.32|2|1435|3183073
it-vogogna|IT12|Vogogna|46.01|8.29|2|1434|3163992
it-chiusano-di-san-domenico|IT04|Chiusano di San Domenico|40.93|14.92|2|1434|3178758
it-pogno|IT12|Pogno|45.76|8.39|2|1433|3170417
it-castelnuovo-bocca-d-adda|IT09|Castelnuovo Bocca d'Adda|45.11|9.86|2|1433|3179534
pl-lututow|PL74|Lututów|51.37|18.43|2|1432|3092646
it-scarnafigi|IT12|Scarnafigi|44.68|7.57|2|1432|3166958
it-monteprandone|IT10|Monteprandone|42.92|13.84|2|1432|3172796
it-san-romano-in-garfagnana|IT16|San Romano in Garfagnana|44.17|10.35|2|1432|6534680
it-servigliano|IT10|Servigliano|43.08|13.49|2|1431|3166619
it-borgo-san-martino|IT12|Borgo San Martino|45.09|8.52|2|1430|3181753
pl-polska-cerekiew|PL79|Polska Cerekiew|50.23|18.13|2|1429|3088418
it-spinoso|IT02|Spinoso|40.27|15.97|2|1429|3166240
it-castelvenere|IT04|Castelvenere|41.23|14.55|2|1429|3179454
it-boara-pisani|IT20|Boara Pisani|45.11|11.78|2|1429|6535591
it-nule|IT14|Nule|40.46|9.19|2|1427|3172159
it-giussago|IT09|Giussago|45.28|9.14|2|1427|3176043
it-bascape|IT09|Bascapè|45.31|9.31|2|1427|3182318
pl-baranow-sandomierski|PL80|Baranów Sandomierski|50.5|21.54|2|1426|776403
it-villimpenta|IT09|Villimpenta|45.14|11.03|2|1426|3164094
it-solero|IT12|Solero|44.92|8.51|2|1426|3166430
it-montecilfone|IT11|Montecilfone|41.9|14.84|2|1423|3172970
it-gordona|IT09|Gordona|46.29|9.37|2|1423|3176000
it-frisa|IT01|Frisa|42.27|14.38|2|1423|3176527
pl-nowa-slupia|PL84|Nowa Słupia|50.86|21.09|2|1422|763764
it-brenna|IT09|Brenna|45.74|9.19|2|1422|3181571
it-san-teodoro-15|IT15|San Teodoro|37.85|14.7|2|1421|2523271
it-trinita|IT12|Trinità|44.51|7.76|2|1421|3165168
it-retorbido|IT09|Retorbido|44.95|9.04|2|1419|3169468
it-livinallongo-del-col-di-lana|IT20|Livinallongo del Col di Lana|46.48|11.95|2|1417|3174663
it-villanovafranca|IT14|Villanovafranca|39.64|9|2|1416|2522742
it-gizzeria|IT03|Gizzeria|38.98|16.21|2|1416|2524593
pl-potegowo|PL82|Potęgowo|54.48|17.49|2|1416|3088220
it-pomponesco|IT09|Pomponesco|44.93|10.59|2|1415|3170331
it-serina|IT09|Serina|45.87|9.73|2|1413|3166704
it-orciano-di-pesaro|IT10|Orciano di Pesaro|43.69|12.97|2|1413|3171977
it-castelnuovo-della-daunia|IT13|Castelnuovo della Daunia|41.58|15.12|2|1412|3179530
it-barbarano-vicentino|IT20|Barbarano Vicentino|45.41|11.54|2|1412|3182399
pl-frampol|PL75|Frampol|50.67|22.67|2|1411|772492
it-sutera|IT15|Sutera|37.52|13.73|2|1411|2522980
pl-obrowo|PL73|Obrowo|52.97|18.88|2|1410|3090373
it-varano-de-melegari|IT05|Varano De' Melegari|44.69|10.01|2|1408|3164712
it-pray|IT12|Pray|45.68|8.21|2|1408|3169892
it-colliano|IT04|Colliano|40.72|15.29|2|1408|3178320
it-arta-terme|IT06|Arta Terme|46.48|13.02|2|1408|3182783
it-vezza-d-alba|IT12|Vezza d'Alba|44.76|8.01|2|1408|6534853
it-gaggio-montano|IT05|Gaggio Montano|44.2|10.94|2|1407|3176433
it-divignano|IT12|Divignano|45.66|8.6|2|1407|3177573
it-casalnuovo-monterotaro|IT13|Casalnuovo Monterotaro|41.62|15.1|2|1407|3180171
pl-nowy-zmigrod|PL80|Nowy Żmigród|49.6|21.52|2|1406|763519
it-arcevia|IT10|Arcevia|43.5|12.95|2|1406|3182916
it-isola-del-giglio|IT16|Isola del Giglio|42.36|10.91|2|1406|6534705
it-torre-orsaia|IT04|Torre Orsaia|40.13|15.47|2|1405|3165430
it-pianico|IT09|Pianico|45.81|10.04|2|1405|6534501
it-rende|IT03|Rende|39.33|16.18|2|1404|2523623
it-bonefro|IT11|Bonefro|41.71|14.93|2|1404|3181888
pl-gozdowo|PL78|Gozdowo|52.72|19.69|2|1403|3098575
pl-latowicz|PL78|Latowicz|52.03|21.81|2|1401|766675
pl-zyrzyn|PL75|Żyrzyn|51.5|22.09|2|1400|752963
pl-zyrakow|PL80|Żyraków|50.09|21.4|2|1400|752968
pl-zakrzowek|PL75|Zakrzówek|50.95|22.38|2|1400|754027
pl-stubno|PL80|Stubno|49.9|22.96|2|1400|757948
pl-miedzna-78|PL78|Miedzna|52.47|22.09|2|1400|764876
pl-gowarczow|PL84|Gowarczów|51.28|20.44|2|1400|771687
pl-dzikowiec|PL80|Dzikowiec|50.27|21.84|2|1400|772662
pl-dabrowno|PL85|Dąbrówno|53.43|20.04|2|1400|773478
pl-trzebiel|PL76|Trzebiel|51.63|14.82|2|1400|3083134
pl-swidnica-76|PL76|Świdnica|51.89|15.39|2|1400|3084092
pl-skulsk|PL86|Skulsk|52.48|18.33|2|1400|3085663
pl-skoroszyce|PL79|Skoroszyce|50.6|17.38|2|1400|3085757
pl-pokoj|PL79|Pokój|50.9|17.84|2|1400|3088526
pl-krzeszyce|PL76|Krzeszyce|52.58|15.01|2|1400|3094488
pl-jezow|PL74|Jeżów|51.81|19.97|2|1400|3097137
pl-grodziec|PL86|Grodziec|52.04|18.06|2|1400|3098309
pl-gasawa|PL73|Gąsawa|52.77|17.76|2|1400|3099473
it-valsinni|IT02|Valsinni|40.17|16.44|2|1400|3164756
it-brentino-belluno|IT20|Brentino Belluno|45.66|10.89|2|1400|6534597
it-santa-lucia-di-serino|IT04|Santa Lucia di Serino|40.87|14.88|2|1399|3167604
it-capodimonte|IT07|Capodimonte|42.55|11.91|2|1399|3180689
it-ruda|IT06|Ruda|45.84|13.4|2|1399|3217430
it-tovo-san-giacomo|IT08|Tovo San Giacomo|44.18|8.27|2|1399|6535087
it-graniti|IT15|Graniti|37.89|15.22|2|1399|6535665
it-magliano-romano|IT07|Magliano Romano|42.16|12.44|2|1398|3174257
it-villotta|IT06|Villotta|45.86|12.75|2|1397|3164087
it-altavilla-silentina|IT04|Altavilla Silentina|40.53|15.13|2|1397|3183170
it-pieve-di-bono|IT17|Pieve di Bono|45.94|10.64|2|1396|6534585
it-chiaverano|IT12|Chiaverano|45.5|7.9|2|1396|6535392
it-ponte-di-nanto|IT20|Ponte di Nanto|45.42|11.59|2|1395|9036115
pl-zapolice|PL74|Zapolice|51.54|18.88|2|1394|3080696
it-santa-margherita-d-adige|IT20|Santa Margherita d'Adige|45.21|11.56|2|1394|3167596
it-valle-di-cadore|IT20|Valle di Cadore|46.42|12.33|2|1394|3219716
it-senales|IT17|Senales|46.71|10.91|2|1394|6534789
it-vallarsa|IT17|Vallarsa|45.78|11.12|2|1393|6534595
it-vezzano-ligure|IT08|Vezzano Ligure|44.14|9.89|2|1392|3164451
it-lessona|IT12|Lessona|45.59|8.19|2|1392|3174826
it-albidona|IT03|Albidona|39.92|16.47|2|1391|2525756
it-pieve-san-giacomo|IT09|Pieve San Giacomo|45.13|10.19|2|1391|3170734
it-carenno|IT09|Carenno|45.8|9.46|2|1391|3180529
it-villabassa|IT17|Villabassa|46.74|12.17|2|1390|3164301
it-endine|IT09|Endine|45.79|9.98|2|1390|3177393
it-roverchiara|IT20|Roverchiara|45.27|11.25|2|1390|6535576
it-bivongi|IT03|Bivongi|38.48|16.45|2|1388|2525543
it-veronella|IT20|Veronella|45.32|11.33|2|1387|3164523
it-offagna|IT10|Offagna|43.53|13.44|2|1386|3172109
it-bione|IT09|Bione|45.67|10.34|2|1386|6534522
it-piana-di-monte-verna|IT04|Piana di Monte Verna|41.17|14.33|2|1386|6535629
it-villafranca-sicula|IT15|Villafranca Sicula|37.59|13.29|2|1383|2522762
it-domaso|IT09|Domaso|46.15|9.33|2|1383|3177540
it-zeri|IT16|Zeri|44.35|9.76|2|1382|6534679
it-banzi|IT02|Banzi|40.86|16.01|2|1381|3182425
it-aggius|IT14|Aggius|40.93|9.07|2|1381|3183443
it-nigoline-bonomelli|IT09|Nigoline-Bonomelli|45.63|9.99|2|1381|8949193
it-nomi|IT17|Nomi|45.93|11.07|2|1380|3172220
it-campiglia-marittima|IT16|Campiglia Marittima|43.06|10.61|2|1379|3181012
it-busachi|IT14|Busachi|40.03|8.89|2|1378|3181384
it-maclodio|IT09|Maclodio|45.48|10.04|2|1378|6535197
it-pietrafitta|IT03|Pietrafitta|39.26|16.34|2|1377|2523790
it-nocera-terinese|IT03|Nocera Terinese|39.03|16.17|2|1377|2524000
it-strigno|IT17|Strigno|46.07|11.52|2|1377|3166091
it-novate-mezzola|IT09|Novate Mezzola|46.22|9.45|2|1377|3172185
it-londa|IT16|Londa|43.86|11.56|2|1377|3174605
it-bardello|IT09|Bardello|45.84|8.7|2|1377|6535090
it-calamonaci|IT15|Calamonaci|37.53|13.29|2|1375|2525465
pl-lubsza|PL79|Lubsza|50.92|17.52|2|1375|3092806
it-caspoggio|IT09|Caspoggio|46.26|9.86|2|1375|3179802
it-monteflavio|IT07|Monteflavio|42.11|12.83|2|1374|3172925
it-tarsia|IT03|Tarsia|39.62|16.27|2|1373|2522973
it-trecchina|IT02|Trecchina|40.03|15.78|2|1373|3165274
it-scandriglia|IT07|Scandriglia|42.16|12.84|2|1373|3166983
pl-szlichtyngowa|PL76|Szlichtyngowa|51.71|16.24|2|1372|3083664
it-monterosso-al-mare|IT08|Monterosso al Mare|44.15|9.65|2|1372|3172769
it-bornasco|IT09|Bornasco|45.27|9.22|2|1371|3181729
it-bompietro|IT15|Bompietro|37.74|14.09|2|1370|2525534
pl-bierawa|PL79|Bierawa|50.28|18.24|2|1370|3103388
it-roviano|IT07|Roviano|42.03|12.99|2|1370|3168847
pl-babice-77|PL77|Babice|50.07|19.45|2|1369|3104018
it-villa-estense|IT20|Villa Estense|45.17|11.67|2|1369|3164252
it-torriglia|IT08|Torriglia|44.52|9.16|2|1369|3165392
it-comazzo|IT09|Comazzo|45.44|9.46|2|1369|3178241
it-altivole|IT20|Altivole|45.75|11.96|2|1369|6535016
it-san-michele-mondovi|IT12|San Michele Mondovì|44.38|7.91|2|1368|3167957
it-gerenzago|IT09|Gerenzago|45.21|9.36|2|1367|3176196
it-cortenuova|IT09|Cortenuova|45.54|9.79|2|1367|6535165
it-poggiorsini|IT13|Poggiorsini|40.91|16.26|2|1367|6535310
it-bassignana|IT12|Bassignana|45|8.73|2|1366|3182292
it-monforte-san-giorgio|IT15|Monforte San Giorgio|38.16|15.38|2|1365|2524093
pl-tuchomie|PL82|Tuchomie|54.12|17.34|2|1365|3083039
it-roccabianca|IT05|Roccabianca|45.01|10.22|2|1365|3169199
it-castellina-in-chianti|IT16|Castellina in Chianti|43.46|11.29|2|1365|3179623
it-lanzada|IT09|Lanzada|46.27|9.87|2|1365|6535765
it-villafalletto|IT12|Villafalletto|44.55|7.54|2|1364|3164250
it-santa-fiora|IT16|Santa Fiora|42.83|11.58|2|1364|3167655
it-pesche|IT11|Pesche|41.61|14.28|2|1363|3171158
it-balzola|IT12|Balzola|45.18|8.4|2|1363|3182436
it-castello-del-matese|IT04|Castello del Matese|41.37|14.38|2|1363|6535627
it-pettineo|IT15|Pettineo|37.97|14.29|2|1362|2523813
it-pinarolo-po|IT09|Pinarolo Po|45.07|9.17|2|1362|6535217
pl-mala-wies|PL78|Mała Wieś|52.46|20.1|2|1361|7535566
it-farra-d-isonzo|IT06|Farra d'Isonzo|45.91|13.52|2|1360|6535599
it-sappada|IT06|Sappada|46.57|12.68|2|1359|3167153
it-sanarica|IT13|Sanarica|40.09|18.35|2|1359|3168574
it-montoggio|IT08|Montoggio|44.52|9.05|2|1359|3172656
it-grandola-ed-uniti|IT09|Grandola ed Uniti|46.02|9.21|2|1358|6534475
it-montese|IT05|Montese|44.27|10.95|2|1357|3172735
it-frassineto-po|IT12|Frassineto Po|45.13|8.54|2|1357|3176578
it-san-pietro-in-guarano|IT03|San Pietro in Guarano|39.34|16.31|2|1355|2523386
it-asigliano-vercellese|IT12|Asigliano Vercellese|45.26|8.41|2|1355|6535429
it-ollolai|IT14|Ollolai|40.17|9.18|2|1354|3172043
it-flumeri|IT04|Flumeri|41.08|15.15|2|1354|3176901
it-filogaso|IT03|Filogaso|38.68|16.23|2|1353|2524751
it-isnello|IT15|Isnello|37.94|14.01|2|1352|2524496
it-roncone|IT17|Roncone|45.98|10.67|2|1352|3168993
it-sant-angelo-muxaro|IT15|Sant'Angelo Muxaro|37.48|13.55|2|1350|2523306
pl-lack|PL78|Łąck|52.47|19.61|2|1350|3094043
it-masera|IT12|Masera|46.14|8.33|2|1349|3173801
it-pegolotte|IT20|Pegolotte|45.19|12.04|2|1346|3171303
it-issogne|IT19|Issogne|45.65|7.69|2|1346|3175403
it-seui|IT14|Seui|39.84|9.32|2|1345|2523133
it-castro-09|IT09|Castro|45.8|10.07|2|1345|3179380
it-ticineto|IT12|Ticineto|45.1|8.55|2|1343|3165683
it-anzano-di-puglia|IT13|Anzano di Puglia|41.12|15.29|2|1343|3183009
it-fumone|IT07|Fumone|41.73|13.27|2|1342|3176486
it-badesi|IT14|Badesi|40.96|8.88|2|1342|3182589
pl-potok-gorny|PL75|Potok Górny|50.38|22.56|2|1341|761363
it-florinas|IT14|Florinas|40.65|8.67|2|1341|3176903
it-ghiare-madonna|IT12|Ghiare-Madonna|44.81|8.37|2|1341|8949210
it-lanzo-d-intelvi|IT09|Lanzo d'Intelvi|45.98|9.02|2|1340|3175152
it-montecastrilli|IT18|Montecastrilli|42.65|12.49|2|1339|3172998
it-carlino|IT06|Carlino|45.8|13.19|2|1339|3180498
it-canneto-pavese|IT09|Canneto Pavese|45.05|9.28|2|1338|3180806
it-bovegno|IT09|Bovegno|45.79|10.27|2|1338|3181649
it-caulonia|IT03|Caulonia|38.38|16.41|2|1337|2525053
it-sevegliano|IT06|Sevegliano|45.89|13.31|2|1336|3217435
it-mazzarra-sant-andrea|IT15|Mazzarrà Sant'Andrea|38.09|15.14|2|1335|2524199
it-bizzarone|IT09|Bizzarone|45.83|8.94|2|1335|6534409
it-melissa|IT03|Melissa|39.31|17.03|2|1334|2524185
it-venzone|IT06|Venzone|46.33|13.14|2|1334|3164570
it-centola|IT04|Centola|40.07|15.31|2|1334|3179157
it-buonalbergo|IT04|Buonalbergo|41.22|14.98|2|1332|3181410
it-san-pietro-di-morubio|IT20|San Pietro di Morubio|45.24|11.23|2|1332|6535577
it-bortigali|IT14|Bortigali|40.28|8.84|2|1331|3181712
it-caldarola|IT10|Caldarola|43.14|13.22|2|1330|3181213
it-pusiano|IT09|Pusiano|45.81|9.28|2|1327|3169746
it-arre|IT20|Arre|45.22|11.93|2|1327|3182802
it-pallagorio|IT03|Pallagorio|39.31|16.91|2|1326|2523910
it-carbonara-al-ticino|IT09|Carbonara al Ticino|45.16|9.06|2|1326|3180572
it-casale-cremasco|IT09|Casale Cremasco|45.43|9.71|2|1326|6534554
it-terrassa-padovana|IT20|Terrassa Padovana|45.24|11.9|2|1326|6534669
pl-tryncza|PL80|Tryńcza|50.16|22.55|2|1325|756748
pl-rzepiennik-strzyzewski|PL77|Rzepiennik Strzyżewski|49.81|21.04|2|1324|759751
it-mazze|IT12|Mazze|45.3|7.93|2|1324|3173682
it-roncaro|IT09|Roncaro|45.23|9.28|2|1324|6534581
it-fivizzano|IT16|Fivizzano|44.24|10.13|2|1323|3176919
it-numana|IT10|Numana|43.51|13.62|2|1322|3172157
it-savelli|IT03|Savelli|39.31|16.78|2|1321|2523215
it-gairo-sant-elena|IT14|Gairo Sant'Elena|39.85|9.5|2|1321|2524683
it-aritzo|IT14|Aritzo|39.96|9.19|2|1321|2525673
it-san-lorenzo-al-mare|IT08|San Lorenzo al Mare|43.85|7.96|2|1321|3168117
it-san-giovanni-incarico|IT07|San Giovanni Incarico|41.5|13.56|2|1321|3168243
it-ceresole-alba|IT12|Ceresole Alba|44.8|7.82|2|1321|6535854
pl-dzikow-stary|PL80|Dzików Stary|50.25|22.93|2|1320|772658
it-carolei|IT03|Carolei|39.25|16.22|2|1320|2525346
it-laterina|IT16|Laterina|43.5|11.72|2|1320|3175067
it-affile|IT07|Affile|41.88|13.1|2|1320|3183457
it-cardedu|IT14|Cardedu|39.8|9.63|2|1319|2592655
it-tornareccio|IT01|Tornareccio|42.04|14.42|2|1317|3165504
pl-kolaczyce|PL80|Kołaczyce|49.81|21.43|2|1316|768827
pl-boleszkowice|PL87|Boleszkowice|52.72|14.57|2|1316|3102975
it-fie-allo-sciliar|IT17|Fiè Allo Sciliar|46.52|11.5|2|1316|3177028
pl-skierbieszow|PL75|Skierbieszów|50.85|23.36|2|1315|759127
it-teor|IT06|Teor|45.85|13.06|2|1314|3165808
it-monteviale|IT20|Monteviale|45.56|11.46|2|1313|3172712
it-collelongo|IT01|Collelongo|41.89|13.58|2|1313|3178385
it-urbana|IT20|Urbana|45.19|11.44|2|1313|6535019
it-ponte-di-legno|IT09|Ponte di Legno|46.26|10.51|2|1312|3170269
it-cancellara|IT02|Cancellara|40.73|15.92|2|1312|3180881
it-la-cassa|IT12|La Cassa|45.18|7.52|2|1312|6535399
it-carpineti|IT05|Carpineti|44.46|10.52|2|1311|3180433
it-berbenno|IT09|Berbenno|45.81|9.57|2|1311|6535160
it-san-vito-cerreto|IT16|San Vito-Cerreto|44.02|10.17|2|1311|8949231
it-sicignano-degli-alburni|IT04|Sicignano degli Alburni|40.56|15.31|2|1310|3166556
it-jelsi|IT11|Jelsi|41.52|14.8|2|1310|3175636
it-cervere|IT12|Cervere|44.63|7.79|2|1310|3179001
it-san-nicola-arcella|IT03|San Nicola Arcella|39.84|15.79|2|1309|2523410
it-sizzano|IT12|Sizzano|45.58|8.44|2|1308|3166478
it-palena|IT01|Palena|41.98|14.14|2|1308|3171611
it-loro-piceno|IT10|Loro Piceno|43.16|13.41|2|1308|3174557
it-lombardore|IT12|Lombardore|45.24|7.74|2|1308|3174615
it-taio|IT17|Taio|46.32|11.07|2|1306|3177618
it-balvano|IT02|Balvano|40.65|15.51|2|1306|3182440
it-san-michele-di-serino|IT04|San Michele di Serino|40.88|14.85|2|1305|3167960
it-gradoli|IT07|Gradoli|42.65|11.86|2|1305|3175957
it-ripe|IT10|Ripe|43.67|13.11|2|1304|3169297
it-verrua-po|IT09|Verrua Po|45.11|9.18|2|1304|6534604
it-mezzanego|IT08|Mezzanego|44.38|9.38|2|1303|3173504
it-masi-torello|IT05|Masi-Torello|44.79|11.8|2|1303|3173789
it-prarostino|IT12|Prarostino|44.87|7.27|2|1302|6534310
it-villa-09|IT09|Villa|45.72|10.28|2|1301|3164307
pl-susiec|PL75|Susiec|50.42|23.2|2|1300|757735
pl-nozdrzec|PL80|Nozdrzec|49.77|22.2|2|1300|763517
pl-medrzechow|PL77|Mędrzechów|50.28|20.95|2|1300|765030
pl-krasnosielc|PL78|Krasnosielc|53.03|21.16|2|1300|767608
pl-jarocin-80|PL80|Jarocin|50.56|22.32|2|1300|770383
pl-iwaniska|PL84|Iwaniska|50.73|21.28|2|1300|770772
pl-bodzanow|PL78|Bodzanów|52.5|20.03|2|1300|775738
it-ales|IT14|Ales|39.77|8.82|2|1300|2525751
pl-zwierzyn|PL76|Zwierzyń|52.83|15.57|2|1300|3079923
pl-widuchowa|PL87|Widuchowa|53.13|14.39|2|1300|3082376
pl-widawa|PL74|Widawa|51.44|18.94|2|1300|3082390
pl-sosnie|PL86|Sośnie|51.47|17.63|2|1300|3085138
pl-rychtal|PL86|Rychtal|51.15|17.85|2|1300|3086544
pl-pawlowiczki|PL79|Pawłowiczki|50.25|18.05|2|1300|3089332
pl-grabow|PL74|Grabów|52.13|19|2|1300|3098502
pl-dabrowice|PL74|Dąbrowice|52.31|19.08|2|1300|3100772
pl-czarnocin|PL74|Czarnocin|51.59|19.68|2|1300|3101136
pl-bledzew|PL76|Bledzew|52.52|15.41|2|1300|3103247
it-velturno|IT17|Velturno|46.67|11.6|2|1300|3164627
it-sagrado|IT06|Sagrado|45.87|13.48|2|1300|3168721
it-ospedaletto-d-alpinolo|IT04|Ospedaletto d'Alpinolo|40.94|14.75|2|1300|3171830
it-anzi|IT02|Anzi|40.52|15.92|2|1299|3183008
it-gergei|IT14|Gergei|39.7|9.1|2|1298|2524636
it-piaggine|IT04|Piaggine|40.34|15.38|2|1298|3171046
it-ossago-lodigiano|IT09|Ossago Lodigiano|45.24|9.54|2|1298|3171817
it-vo|IT20|Vò|45.33|11.64|2|1298|6534626
it-fauglia|IT16|Fauglia|43.57|10.51|2|1297|3177150
it-vezza-d-oglio|IT09|Vezza d'Oglio|46.24|10.4|1|1296|3164457
it-selegas|IT14|Selegas|39.57|9.1|1|1295|2523165
it-moriago-della-battaglia|IT20|Moriago della Battaglia|45.87|12.1|1|1295|3172597
it-cavasso-nuovo|IT06|Cavasso Nuovo|46.19|12.77|1|1295|3179293
it-ronca|IT20|Roncà|45.48|11.29|1|1294|3169030
it-petriolo|IT10|Petriolo|43.22|13.46|1|1294|3171095
it-melara|IT20|Melara|45.06|11.2|1|1294|3173636
it-grisolia|IT03|Grisolia|39.73|15.86|1|1293|2524564
pl-lubien-kujawski|PL73|Lubień Kujawski|52.41|19.16|1|1293|3092950
it-barzio|IT09|Barzio|45.94|9.47|1|1293|6535691
it-moimacco|IT06|Moimacco|46.09|13.37|1|1292|3173307
pl-skalbmierz|PL84|Skalbmierz|50.32|20.4|1|1291|759172
it-castel-di-lucio|IT15|Castel di Lucio|37.89|14.31|1|1291|2525100
it-aliminusa|IT15|Aliminusa|37.86|13.78|1|1291|2525740
it-baratili-san-pietro|IT14|Baratili San Pietro|39.99|8.56|1|1290|2525601
it-montefalco|IT18|Montefalco|42.89|12.65|1|1290|3172941
it-faedis|IT06|Faedis|46.15|13.34|1|1290|3177305
it-bosco-chiesanuova|IT20|Bosco Chiesanuova|45.62|11.03|1|1289|3181689
it-coreno-ausonio|IT07|Coreno Ausonio|41.35|13.78|1|1289|6535051
it-castell-umberto|IT15|Castell'Umberto|38.09|14.81|1|1288|2525088
it-lunano|IT10|Lunano|43.73|12.44|1|1288|3174472
it-santa-maria-imbaro|IT01|Santa Maria Imbaro|42.22|14.45|1|1287|3167539
it-malesco|IT12|Malesco|46.13|8.5|1|1287|3174182
it-garbagna-novarese|IT12|Garbagna Novarese|45.39|8.66|1|1287|6535831
it-trinita-d-agultu|IT14|Trinità d'Agultu|40.99|8.91|1|1287|6692293
it-musei|IT14|Musei|39.3|8.67|1|1285|2524029
it-palazzolo-vercellese|IT12|Palazzolo Vercellese|45.19|8.23|1|1285|3171624
it-cantiano|IT10|Cantiano|43.47|12.63|1|1285|3180768
it-molinara|IT04|Molinara|41.3|14.91|1|1284|3173279
it-castelluccio-valmaggiore|IT13|Castelluccio Valmaggiore|41.34|15.2|1|1284|3179563
it-cantalupo-in-sabina|IT07|Cantalupo in Sabina|42.31|12.65|1|1284|3180775
it-caloveto|IT03|Caloveto|39.51|16.76|1|1283|2525452
it-cetona|IT16|Cetona|42.97|11.9|1|1283|3178933
it-belvedere-ostrense|IT10|Belvedere Ostrense|43.58|13.17|1|1283|3182186
it-pezzana|IT12|Pezzana|45.26|8.48|1|1282|3171071
it-bonemerse|IT09|Bonemerse|45.11|10.08|1|1282|6535226
it-san-basilio|IT14|San Basilio|39.54|9.2|1|1281|2523525
it-bistagno|IT12|Bistagno|44.66|8.37|1|1281|3181997
it-pravisdomini|IT06|Pravisdomini|45.82|12.69|1|1280|3169893
it-bollengo|IT12|Bollengo|45.47|7.94|1|1280|3181930
it-perego|IT09|Perego|45.74|9.36|1|1280|6535355
pl-lopuszno|PL84|Łopuszno|50.95|20.25|1|1279|765981
it-san-giorgio-monferrato|IT12|San Giorgio Monferrato|45.11|8.42|1|1279|6534408
it-montefiore-dell-aso|IT10|Montefiore dell'Aso|43.05|13.76|1|1278|3172928
it-luogosanto|IT14|Luogosanto|41.05|9.21|1|1277|3174451
it-budoni|IT14|Budoni|40.7|9.7|1|1277|6535673
it-sedrina|IT09|Sedrina|45.78|9.62|1|1276|3166821
it-pietralunga|IT18|Pietralunga|43.44|12.43|1|1276|3170795
it-ormea|IT12|Ormea|44.16|7.93|1|1276|3171942
it-quaregna|IT12|Quaregna|45.58|8.16|1|1276|6535683
it-san-fili|IT03|San Fili|39.34|16.14|1|1275|2523497
it-cavaglio-d-agogna|IT12|Cavaglio D'Agogna|45.61|8.49|1|1275|6535441
it-colli-del-tronto|IT10|Colli del Tronto|42.88|13.75|1|1274|3178314
it-niardo|IT09|Niardo|45.98|10.33|1|1274|6535199
it-dasa|IT03|Dasà|38.57|16.2|1|1272|2524868
it-urzulei|IT14|Urzulei|40.09|9.51|1|1272|3165025
it-ferentillo|IT18|Ferentillo|42.62|12.79|1|1272|3177103
it-ubiale-clanezzo|IT09|Ubiale Clanezzo|45.78|9.62|1|1272|6534516
it-amendolara|IT03|Amendolara|39.95|16.58|1|1270|2525723
it-villa-vicentina|IT06|Villa Vicentina|45.81|13.39|1|1270|3164111
it-premosello-chiovenda|IT12|Premosello-Chiovenda|46|8.33|1|1270|3169859
it-longiano|IT05|Longiano|44.07|12.33|1|1270|3174593
it-valstrona|IT12|Valstrona|45.91|8.34|1|1270|6534841
it-san-sosti|IT03|San Sosti|39.66|16.03|1|1269|2523371
it-staffolo|IT10|Staffolo|43.43|13.18|1|1269|3166216
it-santa-giuletta|IT09|Santa Giuletta|45.03|9.18|1|1269|3167642
it-canove-di-roana|IT20|Canove di Roana|45.86|11.47|1|1269|9036120
pl-stare-babice|PL78|Stare Babice|52.26|20.83|1|1268|758343
it-ayas|IT19|Ayas|45.82|7.69|1|1268|6534419
it-sant-alessio-siculo|IT15|Sant'Alessio Siculo|37.93|15.35|1|1265|2523340
it-san-marcello|IT10|San Marcello|43.58|13.21|1|1265|3168094
it-castignano|IT10|Castignano|42.94|13.63|1|1265|3179396
it-santa-maria-maggiore|IT12|Santa Maria Maggiore|46.14|8.46|1|1264|3167528
it-san-giacomo-delle-segnate|IT09|San Giacomo delle Segnate|44.97|11.03|1|1264|3168326
it-mariano-del-friuli|IT06|Mariano del Friuli|45.92|13.46|1|1264|3173948
it-arzene|IT06|Arzene|46|12.85|1|1263|3182763
it-san-martino-al-tagliamento|IT06|San Martino al Tagliamento|46.02|12.87|1|1263|3220328
pl-ulhowek|PL75|Ulhówek|50.45|23.8|1|1262|756351
it-trevenzuolo|IT20|Trevenzuolo|45.27|10.93|1|1262|3165210
it-pietracatella|IT11|Pietracatella|41.58|14.87|1|1261|3170816
it-fara-filiorum-petri|IT01|Fara Filiorum Petri|42.24|14.18|1|1260|3177210
it-rivarolo-del-re|IT09|Rivarolo del Re|45.03|10.47|1|1259|3169252
it-cerva|IT03|Cerva|39.02|16.75|1|1258|2525019
it-rapino|IT01|Rapino|42.21|14.18|1|1258|3169594
it-casalgrasso|IT12|Casalgrasso|44.82|7.62|1|1258|3180190
it-camerota|IT04|Camerota|40.03|15.37|1|1258|3181091
it-barberino-val-d-elsa|IT16|Barberino Val d'Elsa|43.54|11.17|1|1258|3182389
it-silius|IT14|Silius|39.52|9.29|1|1257|2523103
it-barumini|IT14|Barumini|39.7|9|1|1257|2525589
it-valduggia|IT12|Valduggia|45.73|8.33|1|1257|3164927
pl-zabia-wola|PL78|Żabia Wola|52.03|20.69|1|1256|754386
it-san-donato-val-di-comino|IT07|San Donato Val di Comino|41.71|13.81|1|1256|3168413
it-santa-sofia-d-epiro|IT03|Santa Sofia d'Epiro|39.55|16.33|1|1255|2523285
it-ortueri|IT14|Ortueri|40.04|8.99|1|1255|3171881
it-fontevivo|IT05|Fontevivo|44.86|10.17|1|1254|3176782
it-albano-di-lucania|IT02|Albano di Lucania|40.59|16.04|1|1254|3183357
it-san-genesio-atesino|IT17|San Genesio Atesino|46.53|11.33|1|1253|3168345
it-ceregnano|IT20|Ceregnano|45.05|11.87|1|1253|3179102
it-castelseprio|IT09|Castelseprio|45.71|8.86|1|1253|3179468
it-dipignano|IT03|Dipignano|39.24|16.25|1|1252|2525385
it-roncegno|IT17|Roncegno|46.05|11.41|1|1252|3169022
it-pumenengo|IT09|Pumenengo|45.48|9.87|1|1252|3169759
it-castelletto-d-orba|IT12|Castelletto d'Orba|44.68|8.7|1|1252|6535538
pl-jablon|PL75|Jabłoń|51.73|23.09|1|1251|770731
it-grantola|IT09|Grantola|45.95|8.77|1|1251|6535106
it-villa-san-giovanni-in-tuscia|IT07|Villa San Giovanni in Tuscia|42.28|12.05|1|1251|6535621
it-ronago|IT09|Ronago|45.83|8.98|1|1251|6535752
pl-baranowo|PL78|Baranowo|53.18|21.3|1|1250|776407
it-lago|IT03|Lago|39.17|16.15|1|1250|2524468
it-sustinente|IT09|Sustinente|45.07|11.02|1|1250|3166011
it-barisciano|IT01|Barisciano|42.32|13.59|1|1250|3182342
it-pienza|IT16|Pienza|43.08|11.68|1|1249|3170829
it-giuggianello|IT13|Giuggianello|40.09|18.37|1|1249|3176060
pl-brojce|PL87|Brojce|53.96|15.36|1|1248|3102597
it-stroppiana|IT12|Stroppiana|45.23|8.45|1|1248|3166079
it-mesola|IT05|Mesola|44.92|12.23|1|1248|3173533
it-tremezzo|IT09|Tremezzo|45.98|9.22|1|1247|3165252
it-castelsaraceno|IT02|Castelsaraceno|40.16|15.99|1|1247|3179471
it-casalbore|IT04|Casalbore|41.23|15.01|1|1247|3180246
it-san-pietro-val-lemina|IT12|San Pietro Val Lemina|44.91|7.31|1|1247|6535816
it-palermiti|IT03|Palermiti|38.75|16.45|1|1246|2523921
it-zermeghedo|IT20|Zermeghedo|45.48|11.37|1|1245|3163881
it-sordevolo|IT12|Sordevolo|45.57|7.97|1|1245|3166368
it-bonito|IT04|Bonito|41.1|15|1|1245|3181882
it-santa-maria-coghinas|IT14|Santa Maria Coghinas|40.9|8.86|1|1244|3167591
it-san-zeno-di-montagna|IT20|San Zeno di Montagna|45.64|10.73|1|1243|3167162
it-pellezzano|IT04|Pellezzano|40.73|14.76|1|1243|3171283
it-spiazzo|IT17|Spiazzo|46.1|10.74|1|1243|6535566
it-piane-crati|IT03|Piane Crati|39.23|16.32|1|1242|2523806
it-morano-sul-po|IT12|Morano sul Po|45.17|8.37|1|1242|3172621
it-san-giorgio-lucano|IT02|San Giorgio Lucano|40.11|16.39|1|1241|3168293
it-predosa|IT12|Predosa|44.75|8.66|1|1241|3169871
it-paluzza|IT06|Paluzza|46.53|13.02|1|1241|3171541
it-gambatesa|IT11|Gambatesa|41.51|14.91|1|1241|3176338
it-bosco-ex-parmigiano|IT09|Bosco Ex Parmigiano|45.11|10.04|1|1241|8949260
pl-damnica|PL82|Damnica|54.5|17.27|1|1240|3100671
it-vezzano|IT17|Vezzano|46.08|11|1|1239|3164453
it-torino-di-sangro|IT01|Torino di Sangro|42.19|14.54|1|1239|3165522
it-mirabello-monferrato|IT12|Mirabello Monferrato|45.03|8.52|1|1239|3173380
it-giove|IT18|Giove|42.51|12.33|1|1238|3176082
it-agnosine|IT09|Agnosine|45.65|10.35|1|1238|6534529
it-cortenova|IT09|Cortenova|46|9.38|1|1238|6535348
it-roncofreddo-santa-paola|IT05|Roncofreddo-Santa Paola|44.04|12.32|1|1237|3167384
it-senna-lodigiana|IT09|Senna Lodigiana|45.15|9.59|1|1236|3166733
it-piantedo|IT09|Piantedo|46.14|9.43|1|1236|3170925
it-rose|IT03|Rose|39.4|16.29|1|1235|2523584
it-fondachelli-fantina|IT15|Fondachelli-Fantina|37.98|15.18|1|1235|6534813
it-seniga|IT09|Seniga|45.24|10.18|1|1234|3166741
it-bentivoglio|IT05|Bentivoglio|44.64|11.42|1|1234|3182176
it-lozza|IT09|Lozza|45.78|8.86|1|1234|6534397
it-castelnovo-bariano|IT20|Castelnovo Bariano|45.03|11.29|1|1234|6535023
it-savignone|IT08|Savignone|44.56|8.99|1|1234|6535089
it-colle-umberto|IT20|Colle Umberto|45.94|12.34|1|1233|3218633
it-ollastra|IT14|Ollastra|39.95|8.73|1|1233|6535675
it-campofiorito|IT15|Campofiorito|37.75|13.27|1|1232|2525422
it-la-valle|IT17|La Valle|46.66|11.92|1|1232|6534567
it-sedini|IT14|Sedini|40.85|8.82|1|1231|3166824
it-pettorazza-grimani|IT20|Pettorazza Grimani|45.14|11.99|1|1231|3171076
it-pago-veiano|IT04|Pago Veiano|41.24|14.86|1|1231|3171673
it-montegrosso|IT12|Montegrosso|44.82|8.24|1|1231|3172892
it-fubine|IT12|Fubine|44.96|8.43|1|1231|3176505
it-capriata-d-orba|IT12|Capriata d'Orba|44.73|8.69|1|1231|6534699
it-villa-santa-maria|IT01|Villa Santa Maria|41.95|14.35|1|1229|3164134
it-sestola|IT05|Sestola|44.23|10.77|1|1229|3166599
it-santa-maria-la-longa|IT06|Santa Maria la Longa|45.93|13.29|1|1229|3167530
it-piedimulera|IT12|Piedimulera|46.02|8.26|1|1229|3170840
it-venasca|IT12|Venasca|44.56|7.4|1|1227|3164614
it-turano-lodigiano|IT09|Turano Lodigiano|45.25|9.62|1|1227|3165102
it-fombio|IT09|Fombio|45.14|9.68|1|1227|3176846
it-gesturi|IT14|Gesturi|39.73|9.02|1|1226|2524633
it-codrongianos|IT14|Codrongianos|40.66|8.68|1|1226|3178495
it-corte-de-frati|IT09|Corte de' Frati|45.22|10.1|1|1224|6535231
it-prata-centro|IT09|Prata Centro|46.31|9.4|1|1224|8949272
it-tonadico|IT17|Tonadico|46.18|11.84|1|1223|3165571
it-san-lorenzo-di-sebato|IT17|San Lorenzo di Sebato|46.79|11.91|1|1221|3168114
it-massa-martana|IT18|Massa Martana|42.77|12.53|1|1221|3173757
it-rio-marina|IT16|Rio Marina|42.81|10.43|1|1220|3169330
it-ponti-sul-mincio|IT09|Ponti sul Mincio|45.41|10.69|1|1219|6534616
it-santo-stefano-di-cadore|IT20|Santo Stefano di Cadore|46.56|12.55|1|1218|3167244
it-roccaraso|IT01|Roccaraso|41.85|14.08|1|1218|3169145
it-piazza-brembana|IT09|Piazza Brembana|45.95|9.67|1|1218|3170895
it-occimiano|IT12|Occimiano|45.06|8.51|1|1218|3172127
it-luvinate|IT09|Luvinate|45.84|8.77|1|1217|6535108
it-ozzero|IT09|Ozzero|45.37|8.92|1|1216|3171757
it-montopoli-in-sabina|IT07|Montopoli in Sabina|42.25|12.69|1|1216|3172651
it-granozzo-con-monticello|IT12|Granozzo con Monticello|45.36|8.57|1|1216|3175890
it-castiglione-del-genovesi|IT04|Castiglione del Genovesi|40.72|14.85|1|1216|3179422
it-carate-urio|IT09|Carate Urio|45.87|9.12|1|1216|6534414
it-pozzoleone|IT20|Pozzoleone|45.65|11.67|1|1215|3169993
it-curtarolo|IT20|Curtarolo|45.52|11.84|1|1215|3177666
it-castello-09|IT09|Castello|45.57|10.51|1|1215|3179609
it-civitella-san-paolo|IT07|Civitella San Paolo|42.2|12.57|1|1214|3178565
it-carife|IT04|Carife|41.03|15.21|1|1214|3180517
pl-opatow-83|PL83|Opatów|50.96|18.82|1|1213|3090068
it-trambileno|IT17|Trambileno|45.87|11.07|1|1212|6534591
it-calceranica-al-lago|IT17|Calceranica al Lago|46|11.24|1|1212|6535252
it-caccuri|IT03|Caccuri|39.23|16.78|1|1211|2525475
it-parcines|IT17|Parcines|46.68|11.07|1|1211|3171468
it-manocalzati|IT04|Manocalzati|40.94|14.85|1|1211|3174057
it-calvatone|IT09|Calvatone|45.13|10.44|1|1211|3181156
it-berzo-san-fermo|IT09|Berzo San Fermo|45.72|9.9|1|1211|6535161
pl-orchowo|PL86|Orchowo|52.51|18.02|1|1210|3090022
pl-dobron|PL74|Dobroń|51.64|19.25|1|1210|3100327
it-abriola|IT02|Abriola|40.51|15.81|1|1210|3183561
it-spilinga|IT03|Spilinga|38.63|15.91|1|1209|2523020
it-colobraro|IT02|Colobraro|40.19|16.42|1|1209|3178292
it-vistarino|IT09|Vistarino|45.21|9.31|1|1209|6535225
it-monte-porzio|IT10|Monte Porzio|43.69|13.05|1|1208|6535606
it-villa-12|IT12|Villa|44.75|7.9|1|1208|8949279
it-fontanelice|IT05|Fontanelice|44.26|11.56|1|1207|3176812
it-campodoro|IT20|Campodoro|45.49|11.75|1|1207|3180973
it-enego|IT20|Enego|45.94|11.71|1|1207|6535007
it-villa-minozzo|IT05|Villa Minozzo|44.36|10.47|1|1206|3164203
pl-adamowka|PL80|Adamówka|50.26|22.7|1|1205|776780
it-nurallao|IT14|Nurallao|39.79|9.08|1|1205|2523988
it-merlino|IT09|Merlino|45.43|9.43|1|1205|6535716
it-fontaneto-d-agogna|IT12|Fontaneto D'Agogna|45.64|8.48|1|1204|3176801
it-colle-sannita|IT04|Colle Sannita|41.36|14.83|1|1204|3178346
it-pianfei|IT12|Pianfei|44.37|7.71|1|1204|6534847
it-guardea|IT18|Guardea|42.62|12.3|1|1203|3175714
it-pozzaglio-ed-uniti|IT09|Pozzaglio ed Uniti|45.2|10.05|1|1202|3170010
it-dugenta|IT04|Dugenta|41.13|14.45|1|1201|3177453
it-bressanvido|IT20|Bressanvido|45.65|11.63|1|1201|3181549
it-fiumara|IT03|Fiumara|38.21|15.69|1|1201|6534811
pl-zlota|PL84|Złota|50.38|20.59|1|1200|753221
pl-tarnowiec|PL80|Tarnowiec|49.73|21.58|1|1200|757021
pl-szrensk|PL78|Szreńsk|53.01|20.12|1|1200|757240
pl-sadowne|PL78|Sadowne|52.64|21.85|1|1200|759678
pl-oronsko|PL78|Orońsko|51.31|20.99|1|1200|763063
pl-czerwinsk-nad-wisla|PL78|Czerwińsk Nad Wisłą|52.4|20.31|1|1200|773751
pl-cycow|PL75|Cyców|51.3|23.14|1|1200|774030
pl-bojanow|PL80|Bojanów|50.43|21.95|1|1200|775672
it-satriano|IT03|Satriano|38.67|16.48|1|1200|2523217
pl-wilczyn|PL86|Wilczyn|52.49|18.16|1|1200|3081973
pl-wijewo|PL86|Wijewo|51.92|16.19|1|1200|3082044
pl-sokolniki-74|PL74|Sokolniki|51.31|18.33|1|1200|3085219
pl-siedlec|PL86|Siedlec|52.14|16|1|1200|3086080
pl-otyn|PL76|Otyń|51.85|15.71|1|1200|3089612
pl-nowe-warpno|PL87|Nowe Warpno|53.72|14.29|1|1200|3090590
pl-lipce-reymontowskie|PL74|Lipce Reymontowskie|51.9|19.94|1|1200|3093366
pl-galewice|PL74|Galewice|51.34|18.26|1|1200|3099544
pl-bytnica|PL76|Bytnica|52.15|15.17|1|1200|3101951
pl-bojadla|PL76|Bojadła|51.95|15.81|1|1200|3103016
it-monastero-di-vasco|IT12|Monastero di Vasco|44.34|7.82|1|1200|6534359
it-san-giorgio-la-molara|IT04|San Giorgio la Molara|41.28|14.93|1|1199|3168294
it-laviano|IT04|Laviano|40.79|15.31|1|1199|3174994
it-ascea|IT04|Ascea|40.14|15.19|1|1199|3182754
it-castel-di-sasso|IT04|Castel di Sasso|41.19|14.28|1|1199|6534729
it-scurelle|IT17|Scurelle|46.06|11.51|1|1199|6535564
it-fiumedinisi|IT15|Fiumedinisi|38.03|15.38|1|1198|2524745
it-mercatello-sul-metauro|IT10|Mercatello sul Metauro|43.65|12.34|1|1198|3173562
it-cedegolo|IT09|Cedegolo|46.07|10.35|1|1198|3179227
it-carinola|IT04|Carinola|41.19|13.98|1|1198|3180507
it-atzara|IT14|Atzara|39.99|9.08|1|1196|2525647
it-dimaro|IT17|Dimaro|46.33|10.87|1|1196|3177582
it-capriati-a-volturno|IT04|Capriati A Volturno|41.47|14.15|1|1195|3180624
it-povegliano|IT20|Povegliano|45.76|12.21|1|1195|3218758
it-seravezza|IT16|Seravezza|43.99|10.23|1|1194|3166714
it-torno|IT09|Torno|45.86|9.12|1|1193|3165498
it-petrosino-15|IT15|Petrosino|37.88|14.8|1|1193|8949288
it-ricigliano|IT04|Ricigliano|40.67|15.48|1|1191|3169419
it-gazzo|IT20|Gazzo|45.58|11.71|1|1191|3176246
it-chiaromonte|IT02|Chiaromonte|40.12|16.21|1|1191|3178846
it-casale-corte-cerro|IT12|Casale Corte Cerro|45.92|8.41|1|1191|3180221
it-sanfront|IT12|Sanfront|44.65|7.32|1|1190|3168357
it-precenicco|IT06|Precenicco|45.8|13.08|1|1190|3169883
it-cerenzia|IT03|Cerenzia|39.25|16.79|1|1188|2525025
it-pizzoni|IT03|Pizzoni|38.62|16.25|1|1187|2523758
it-sant-antonio-di-gallura|IT14|Sant'Antonio di Gallura|40.99|9.3|1|1187|3167416
pl-radzanowo|PL78|Radzanowo|52.57|19.89|1|1186|3087440
pl-czernica-72|PL72|Czernica|51.05|17.25|1|1186|3101017
it-lardirago|IT09|Lardirago|45.24|9.23|1|1186|3175113
it-dovadola|IT05|Dovadola|44.12|11.89|1|1186|3177493
it-denno|IT17|Denno|46.27|11.05|1|1186|3177623
it-crespino|IT20|Crespino|44.99|11.89|1|1186|3177824
it-cellere|IT07|Cellere|42.51|11.77|1|1186|3179201
it-apecchio|IT10|Apecchio|43.56|12.42|1|1186|3182992
it-casalzuigno|IT09|Casalzuigno|45.91|8.71|1|1185|3180151
it-savigno|IT05|Savigno|44.39|11.07|1|1184|3167029
it-demonte|IT12|Demonte|44.32|7.3|1|1184|3177626
it-agrate-conturbia|IT12|Agrate Conturbia|45.68|8.56|1|1184|6534345
it-cencenighe-agordino|IT20|Cencenighe Agordino|46.35|11.97|1|1183|3179178
it-palazzo-pignano|IT09|Palazzo Pignano|45.39|9.57|1|1183|6534697
it-monzuno|IT05|Monzuno|44.28|11.27|1|1182|3172626
it-blevio|IT09|Blevio|45.84|9.11|1|1182|6534411
it-fontanetto-po|IT12|Fontanetto Po|45.19|8.19|1|1181|3176800
it-ronco-biellese|IT12|Ronco Biellese|45.58|8.09|1|1181|6535337
it-nuxis|IT14|Nuxis|39.15|8.74|1|1180|2523983
it-colonnella|IT01|Colonnella|42.87|13.87|1|1179|3178266
it-petina|IT04|Petina|40.53|15.37|1|1178|3171112
it-cison-di-valmarino|IT20|Cison di Valmarino|45.97|12.14|1|1178|3178636
it-castelleone-di-suasa|IT10|Castelleone di Suasa|43.61|12.98|1|1177|6535609
pl-lipno-86|PL86|Lipno|51.92|16.57|1|1176|3093269
it-terrazzo|IT20|Terrazzo|45.17|11.39|1|1176|3165747
it-pallanzeno|IT12|Pallanzeno|46.04|8.26|1|1176|3171590
it-isola-dovarese|IT09|Isola Dovarese|45.17|10.31|1|1176|3175424
pl-rakow|PL84|Raków|50.67|21.05|1|1174|760657
it-spormaggiore|IT17|Spormaggiore|46.22|11.05|1|1174|3166230
it-faggeto-lario|IT09|Faggeto Lario|45.86|9.16|1|1173|6534472
it-brugnato|IT08|Brugnato|44.24|9.72|1|1172|3181493
it-bianzone|IT09|Bianzone|46.19|10.11|1|1171|3182067
it-montechiaro-d-asti|IT12|Montechiaro d'Asti|45.01|8.11|1|1170|3172974
it-sedegliano|IT06|Sedegliano|46.01|12.98|1|1169|3166827
it-garbagnate|IT09|Garbagnate|45.77|9.3|1|1169|8949299
it-villafranca|IT08|Villafranca|44.03|8.11|1|1168|8949300
it-verrone|IT12|Verrone|45.51|8.12|1|1167|3164515
it-pollein|IT19|Pollein|45.73|7.35|1|1167|3170374
it-quattordio|IT12|Quattordio|44.9|8.4|1|1166|3169688
it-candia-canavese|IT12|Candia Canavese|45.33|7.88|1|1165|3180868
it-pescarolo|IT09|Pescarolo|45.19|10.19|1|1164|3171160
it-pentone|IT03|Pentone|38.99|16.58|1|1163|2523838
pl-miasteczko-krajenskie|PL86|Miasteczko Krajeńskie|53.1|17|1|1163|3092083
it-lama-dei-peligni|IT01|Lama dei Peligni|42.04|14.19|1|1163|3175216
it-cerreto-laziale|IT07|Cerreto Laziale|41.94|12.98|1|1163|3179034
it-meduno|IT06|Meduno|46.22|12.8|1|1162|3173653
it-biandrate|IT12|Biandrate|45.45|8.46|1|1162|3182070
it-brusasco|IT12|Brusasco|45.15|8.06|1|1161|3181472
it-castagneto-carducci|IT16|Castagneto Carducci|43.16|10.61|1|1160|3179762
pl-tluchowo|PL73|Tłuchowo|52.75|19.47|1|1159|3083365
it-stintino|IT14|Stintino|40.95|8.22|1|1159|3166134
pl-trzcinica-86|PL86|Trzcinica|51.17|18|1|1158|3083169
it-teglio|IT09|Teglio|46.17|10.06|1|1158|3165848
it-voghiera|IT05|Voghiera|44.76|11.75|1|1158|6535030
pl-tereszpol|PL75|Tereszpol|50.58|22.88|1|1157|756933
it-guarcino|IT07|Guarcino|41.8|13.31|1|1157|3175718
it-rodengo|IT17|Rodengo|46.78|11.69|1|1157|6534787
it-nemi|IT07|Nemi|41.72|12.72|1|1156|3172328
it-nazzano|IT07|Nazzano|42.23|12.59|1|1156|3172352
it-benna|IT12|Benna|45.52|8.12|1|1156|3182177
it-belcastro|IT03|Belcastro|39.02|16.79|1|1155|6535315
it-san-pietro-viminario|IT20|San Pietro Viminario|45.25|11.82|1|1153|3167810
it-triginto|IT09|Triginto|45.4|9.33|1|1153|8949310
it-san-bernardino-verbano|IT12|San Bernardino Verbano|45.96|8.52|1|1152|6534840
it-rivalta-bormida|IT12|Rivalta Bormida|44.71|8.55|1|1152|6535056
it-rio-di-pusteria|IT17|Rio di Pusteria|46.8|11.67|1|1151|3169345
it-limone-sul-garda|IT09|Limone sul Garda|45.81|10.79|1|1151|3174710
it-collio|IT09|Collio|45.81|10.34|1|1151|3178305
pl-dubiecko|PL80|Dubiecko|49.83|22.39|1|1150|772897
pl-brzeznio|PL74|Brzeźnio|51.49|18.62|1|1150|3102362
it-pacentro|IT01|Pacentro|42.05|13.99|1|1149|3171753
it-montemurro|IT02|Montemurro|40.3|15.99|1|1149|3172827
it-tirolo|IT17|Tirolo|46.69|11.15|1|1149|6534790
it-cambiasca|IT12|Cambiasca|45.96|8.54|1|1149|6535381
it-vallio-terme|IT09|Vallio Terme|45.61|10.4|1|1148|6534753
it-isolaccia|IT09|Isolaccia|46.49|10.29|1|1147|6534732
it-piano-molini-d-isola|IT12|Piano-Molini d'Isola|44.83|8.18|1|1146|3170955
pl-ksiezpol|PL75|Księżpol|50.42|22.74|1|1145|767145
it-acquaformosa|IT03|Acquaformosa|39.72|16.09|1|1145|2525782
it-roseto-valfortore|IT13|Roseto Valfortore|41.38|15.1|1|1145|3168935
it-baia|IT04|Baia|41.3|14.25|1|1145|3182487
it-rota-greca|IT03|Rota Greca|39.47|16.11|1|1143|2523575
it-diso|IT13|Diso|40.01|18.39|1|1143|2524849
it-castelbaldo|IT20|Castelbaldo|45.12|11.46|1|1143|3179741
it-pie-falcade|IT20|Pie' Falcade|46.36|11.87|1|1143|9036126
it-roccanova|IT02|Roccanova|40.21|16.2|1|1142|3169161
it-dozza|IT05|Dozza|44.36|11.64|1|1142|3177489
it-moggio-di-sotto|IT06|Moggio di Sotto|46.41|13.2|1|1142|8949321
it-san-daniele-po|IT09|San Daniele Po|45.07|10.18|1|1141|6534611
it-camisano|IT09|Camisano|45.44|9.75|1|1140|3181076
it-segariu|IT14|Segariu|39.56|8.98|1|1139|2523172
it-scala|IT04|Scala|40.66|14.61|1|1139|3167009
it-caposele|IT04|Caposele|40.82|15.22|1|1139|3180670
it-cervasca|IT12|Cervasca|44.38|7.47|1|1139|6535459
it-calizzano|IT08|Calizzano|44.24|8.12|1|1138|3181186
pl-pacanow|PL84|Pacanów|50.4|21.04|1|1137|762753
it-san-fele|IT02|San Fele|40.82|15.54|1|1137|3168399
it-san-potito-sannitico|IT04|San Potito Sannitico|41.34|14.39|1|1136|3167796
it-fondo|IT17|Fondo|46.44|11.14|1|1135|3176836
it-paludi|IT03|Paludi|39.53|16.68|1|1134|2523900
pl-michalow|PL84|Michałów|50.5|20.46|1|1133|764969
it-pieve-fissiraga|IT09|Pieve Fissiraga|45.26|9.46|1|1133|6535370
it-pettenasco|IT12|Pettenasco|45.82|8.41|1|1133|6535836
it-dego|IT08|Dego|44.44|8.31|1|1131|3177632
it-carpinone|IT11|Carpinone|41.59|14.32|1|1131|3180426
pl-witonia|PL74|Witonia|52.15|19.3|1|1130|3081808
it-morozzo|IT12|Morozzo|44.42|7.71|1|1130|3172579
it-bibbona|IT16|Bibbona|43.27|10.6|1|1130|3182058
it-treppo-grande|IT06|Treppo Grande|46.2|13.15|1|1129|3165234
it-ozzano-monferrato|IT12|Ozzano Monferrato|45.11|8.37|1|1129|3171758
it-mezzomerico|IT12|Mezzomerico|45.62|8.61|1|1129|3173479
it-polonghera|IT12|Polonghera|44.8|7.6|1|1128|6534849
it-fino-del-monte|IT09|Fino del Monte|45.89|9.99|1|1127|6535168
it-badia-al-pino|IT16|Badia al Pino|43.4|11.77|1|1127|8949328
it-sutrio|IT06|Sutrio|46.51|12.99|1|1126|3219195
it-villanova-tulo|IT14|Villanova Tulo|39.78|9.21|1|1126|6535674
it-zerfaliu|IT14|Zerfaliu|39.96|8.71|1|1125|2522683
it-suelli|IT14|Suelli|39.56|9.13|1|1125|2522985
it-pesco-sannita|IT04|Pesco Sannita|41.23|14.81|1|1125|3171124
it-lapio|IT04|Lapio|40.98|14.95|1|1124|3175128
it-grumento-nova|IT02|Grumento Nova|40.28|15.89|1|1124|3175750
pl-jawornik-polski|PL80|Jawornik Polski|49.89|22.29|1|1122|770221
it-lauzacco|IT06|Lauzacco|45.98|13.28|1|1122|3175025
it-gaiole-in-chianti|IT16|Gaiole in Chianti|43.47|11.43|1|1122|3176411
it-montegalda|IT20|Montegalda|45.45|11.68|1|1122|6535010
it-torrecuso|IT04|Torrecuso|41.19|14.68|1|1121|3165462
it-terento|IT17|Terento|46.83|11.78|1|1121|3165796
it-roddi|IT12|Roddi|44.68|7.98|1|1121|6534301
it-sant-agata-di-esaro|IT03|Sant'Agata di Esaro|39.62|15.98|1|1120|2523348
it-bergeggi|IT08|Bergeggi|44.25|8.44|1|1120|3182161
it-godrano|IT15|Godrano|37.9|13.43|1|1119|2524592
it-formicola|IT04|Formicola|41.21|14.23|1|1119|3176735
it-cermes|IT17|Cermes|46.63|11.15|1|1119|3179069
it-salvirola|IT09|Salvirola|45.36|9.78|1|1118|3168604
it-luogosano|IT04|Luogosano|40.99|14.99|1|1118|3174452
it-leonessa|IT07|Leonessa|42.57|12.96|1|1118|3174875
it-premolo|IT09|Premolo|45.87|9.87|1|1118|6534972
it-pimentel|IT14|Pimentel|39.49|9.07|1|1117|2523778
it-viano|IT05|Viano|44.55|10.62|1|1117|3164434
it-san-pietro-al-tanagro|IT04|San Pietro al Tanagro|40.45|15.49|1|1117|3167836
it-ciciliano|IT07|Ciciliano|41.96|12.94|1|1117|3178720
it-villa-di-chiavenna|IT09|Villa di Chiavenna|46.33|9.48|1|1116|3164260
it-san-giorgio-di-lomellina|IT09|San Giorgio di Lomellina|45.17|8.79|1|1116|3168303
it-sassello|IT08|Sassello|44.48|8.49|1|1115|3167092
it-revo|IT17|Revò|46.39|11.06|1|1115|3169458
it-norbello|IT14|Norbello|40.13|8.83|1|1115|3172211
it-guardialfiera|IT11|Guardialfiera|41.8|14.79|1|1115|3175708
it-cavallirio|IT12|Cavallirio|45.66|8.4|1|1115|3179319
it-candiana|IT20|Candiana|45.22|11.99|1|1115|3180866
it-hone|IT19|Hone|45.61|7.74|1|1115|6534906
it-caresanablot|IT12|Caresanablot|45.36|8.39|1|1115|6535430
it-suni|IT14|Suni|40.28|8.55|1|1114|3166030
it-stimigliano|IT07|Stimigliano|42.3|12.56|1|1114|3166135
it-bonea|IT04|Bonea|41.07|14.62|1|1114|3181889
it-apollosa|IT04|Apollosa|41.09|14.7|1|1114|3182985
it-imer|IT17|Imer|46.15|11.79|1|1114|6535799
it-frascarolo|IT09|Frascarolo|45.05|8.68|1|1112|6534980
pl-czarna-dabrowka|PL82|Czarna Dąbrówka|54.36|17.56|1|1112|7535732
it-masullas|IT14|Masullas|39.7|8.78|1|1111|2524209
it-san-nicola-da-crissa|IT03|San Nicola da Crissa|38.66|16.29|1|1110|2523409
it-viverone|IT12|Viverone|45.43|8.05|1|1110|6535687
it-pontebba|IT06|Pontebba|46.51|13.31|1|1109|3170297
it-piario|IT09|Piario|45.9|9.93|1|1109|6534502
it-san-lorenzo-in-banale|IT17|San Lorenzo in Banale|46.08|10.91|1|1109|6535563
it-villasalto|IT14|Villasalto|39.49|9.39|1|1108|2522731
it-san-gregorio-da-sassola|IT07|San Gregorio da Sassola|41.92|12.87|1|1108|3168190
it-villamagna|IT01|Villamagna|42.33|14.24|1|1107|3164213
it-monterenzio|IT05|Monterenzio|44.33|11.4|1|1107|3172784
it-sezzadio|IT12|Sezzadio|44.78|8.57|1|1107|6534901
it-vazzano|IT03|Vazzano|38.63|16.25|1|1106|2522792
it-ponso|IT20|Ponso|45.18|11.58|1|1106|3170320
it-castello-molina-di-fiemme|IT17|Castello Molina di Fiemme|46.28|11.43|1|1106|3179585
it-alserio|IT09|Alserio|45.78|9.2|1|1106|6534926
pl-milanow|PL75|Milanów|51.7|22.89|1|1105|764751
it-ozegna|IT12|Ozegna|45.35|7.75|1|1105|3171762
it-celle-di-bulgheria|IT04|Celle di Bulgheria|40.1|15.4|1|1105|3179206
it-arcinazzo-romano|IT07|Arcinazzo Romano|41.88|13.11|1|1105|6535043
it-villanova-del-battista|IT04|Villanova del Battista|41.12|15.16|1|1102|3164182
it-comabbio|IT09|Comabbio|45.77|8.68|1|1102|3178247
it-castelfranci|IT04|Castelfranci|40.93|15.04|1|1102|3179690
it-rodero|IT09|Rodero|45.82|8.92|1|1102|6535751
it-villassio|IT09|Villassio|45.86|9.84|1|1102|8949349
pl-zarszyn|PL80|Zarszyn|49.58|22.01|1|1101|753776
pl-dabrowa|PL73|Dąbrowa|52.75|17.94|1|1101|3100820
it-san-chirico-raparo|IT02|San Chirico Raparo|40.19|16.08|1|1101|3168479
pl-wodzislaw|PL84|Wodzisław|50.52|20.19|1|1100|755439
pl-pawlow|PL84|Pawłów|50.96|21.12|1|1100|762548
pl-parysow|PL78|Parysów|51.98|21.68|1|1100|762619
pl-olszanica|PL80|Olszanica|49.48|22.44|1|1100|763244
pl-gielniow|PL78|Gielniów|51.4|20.48|1|1100|772236
pl-falkow|PL84|Fałków|51.14|20.11|1|1100|772561
pl-lyszkowice|PL74|Łyszkowice|51.99|19.91|1|1100|3092616
pl-lysomice|PL73|Łysomice|53.09|18.62|1|1100|3092618
pl-lubnice|PL74|Łubnice|51.16|18.29|1|1100|3092895
pl-izbicko|PL79|Izbicko|50.57|18.16|1|1100|3097839
pl-domaszowice|PL79|Domaszowice|51.04|17.89|1|1100|3100193
pl-deszczno|PL76|Deszczno|52.67|15.32|1|1100|3100465
pl-czajkow|PL86|Czajków|51.49|18.33|1|1100|3101224
pl-burzenin|PL74|Burzenin|51.46|18.83|1|1100|3102046
pl-braszewice|PL74|Brąszewice|51.5|18.45|1|1100|3102673
pl-bogdaniec|PL76|Bogdaniec|52.69|15.07|1|1100|3103091
it-sovicille|IT16|Sovicille|43.28|11.23|1|1100|3166318
it-badalucco|IT08|Badalucco|43.92|7.85|1|1100|3182597
it-virle-piemonte|IT12|Virle Piemonte|44.86|7.57|1|1099|3164062
it-piobesi-d-alba|IT12|Piobesi d'Alba|44.73|7.98|1|1099|3170679
pl-szydlow|PL84|Szydłów|50.59|21.01|1|1097|757182
it-cropalati|IT03|Cropalati|39.52|16.73|1|1097|2524884
it-petrella-tifernina|IT11|Petrella Tifernina|41.69|14.7|1|1097|3171100
it-castello-tesino|IT17|Castello Tesino|46.06|11.63|1|1097|3179572
it-alfano|IT04|Alfano|40.18|15.42|1|1097|3183294
it-vernante|IT12|Vernante|44.24|7.53|1|1096|3164538
it-sauze-d-oulx|IT12|Sauze d'Oulx|45.03|6.86|1|1096|3167045
it-magnacavallo|IT09|Magnacavallo|45.01|11.18|1|1095|3174253
it-fiesco|IT09|Fiesco|45.34|9.78|1|1095|6535233
it-lama|IT05|Lama|44.31|10.73|1|1094|3175208
it-talamello|IT05|Talamello|43.91|12.28|1|1093|3165972
it-palmas-arborea|IT14|Palmas Arborea|39.88|8.64|1|1092|2523904
it-capistrano|IT03|Capistrano|38.69|16.29|1|1092|2525388
it-nesso|IT09|Nesso|45.91|9.16|1|1092|6534429
it-corvino-san-quirico|IT09|Corvino San Quirico|45.01|9.16|1|1092|6534535
it-venarotta|IT10|Venarotta|42.88|13.49|1|1091|3164616
it-schivenoglia|IT09|Schivenoglia|44.99|11.07|1|1091|6535245
it-sarconi|IT02|Sarconi|40.25|15.89|0|1090|3167135
it-ottobiano|IT09|Ottobiano|45.15|8.83|0|1090|3171774
pl-chlewiska|PL78|Chlewiska|51.24|20.77|0|1089|774535
it-terranova-di-pollino|IT02|Terranova di Pollino|39.98|16.3|0|1089|2522957
it-calice-ligure|IT08|Calice Ligure|44.2|8.3|0|1089|6535083
it-verceia|IT09|Verceia|46.2|9.45|0|1088|3164566
it-scandolara-ravara|IT09|Scandolara Ravara|45.05|10.3|0|1088|3166986
it-fuscaldo|IT03|Fuscaldo|39.41|16.03|0|1086|2524691
it-zenson-di-piave|IT20|Zenson di Piave|45.68|12.49|0|1086|3163888
it-castel-viscardo|IT18|Castel Viscardo|42.75|12|0|1085|3179445
it-cerchiara-di-calabria|IT03|Cerchiara di Calabria|39.86|16.38|0|1084|2525027
it-rocchetta-a-volturno|IT11|Rocchetta a Volturno|41.63|14.09|0|1083|3169113
it-padru|IT14|Padru|40.77|9.52|0|1083|3171721
it-fragneto-monforte|IT04|Fragneto Monforte|41.25|14.76|0|1083|3176614
it-san-vito-al-torre|IT06|San Vito al Torre|45.9|13.38|0|1083|3217440
it-pieranica|IT09|Pieranica|45.43|9.61|0|1083|6535238
it-lagnasco|IT12|Lagnasco|44.63|7.55|0|1083|6535466
it-rocca-di-mezzo|IT01|Rocca di Mezzo|42.2|13.52|0|1082|3169182
it-casaletto-ceredano|IT09|Casaletto Ceredano|45.32|9.62|0|1082|3180195
it-parghelia|IT03|Parghelia|38.68|15.92|0|1081|2523876
it-loceri|IT14|Loceri|39.86|9.58|0|1081|2524372
pl-wielgie|PL73|Wielgie|52.74|19.26|0|1081|3082310
it-montagano|IT11|Montagano|41.65|14.67|0|1081|3173116
it-postiglione|IT04|Postiglione|40.56|15.23|0|1080|3170035
it-atena-lucana|IT04|Atena Lucana|40.45|15.56|0|1080|3182702
it-galgagnano|IT09|Galgagnano|45.36|9.45|0|1079|6535711
it-schiavon|IT20|Schiavon|45.7|11.65|0|1077|3166929
it-san-marco-la-catola|IT13|San Marco la Catola|41.52|15.01|0|1077|3168073
it-montebello|IT09|Montebello|45|9.1|0|1076|3173033
pl-ruda-huta|PL75|Ruda-Huta|51.24|23.59|0|1076|7534559
it-sarmede|IT20|Sarmede|45.98|12.39|0|1075|3167122
it-petralia-soprana|IT15|Petralia Soprana|37.8|14.11|0|1074|2523822
it-barrali|IT14|Barrali|39.48|9.1|0|1074|2525592
it-mottafollone|IT03|Mottafollone|39.65|16.06|0|1072|2524044
it-toro|IT11|Toro|41.57|14.76|0|1072|3165495
it-rotello|IT11|Rotello|41.75|15.01|0|1072|3168897
it-ricco-del-golfo|IT08|Riccò del Golfo|44.15|9.76|0|1072|3169423
it-piazza-al-serchio-san-michele|IT16|Piazza al Serchio-San Michele|44.18|10.3|0|1071|3170896
it-monasterolo-di-savigliano|IT12|Monasterolo di Savigliano|44.69|7.62|0|1071|6535471
pl-brody-76|PL76|Brody|51.79|14.77|0|1070|3102615
it-inverno-e-monteleone|IT09|Inverno e Monteleone|45.2|9.39|0|1069|6534536
it-villachiara|IT09|Villachiara|45.35|9.93|0|1068|3164279
it-castello-d-agogna|IT09|Castello d'Agogna|45.23|8.69|0|1068|6535211
it-teora|IT04|Teora|40.85|15.25|0|1067|3165807
it-riomaggiore|IT08|Riomaggiore|44.1|9.74|0|1067|3169333
it-bosaro|IT20|Bosaro|45|11.76|0|1067|3181704
it-fornace|IT17|Fornace|46.12|11.21|0|1067|6535262
it-sermoneta|IT07|Sermoneta|41.55|12.98|0|1066|3166695
it-busso|IT11|Busso|41.55|14.56|0|1066|3181360
it-bevilacqua|IT20|Bevilacqua|45.23|11.39|0|1066|3182087
it-roghudi|IT03|Roghudi|37.92|15.77|0|1066|6534812
it-genivolta|IT09|Genivolta|45.33|9.88|0|1065|3176226
it-ricengo|IT09|Ricengo|45.41|9.72|0|1065|6535240
it-anoia-inferiore|IT03|Anoia Inferiore|38.44|16.08|0|1064|2525706
it-buscemi|IT15|Buscemi|37.09|14.88|0|1063|2525483
it-molveno|IT17|Molveno|46.14|10.96|0|1063|3173203
it-controguerra|IT01|Controguerra|42.85|13.82|0|1063|3178153
it-torre-pallavicina|IT09|Torre Pallavicina|45.45|9.88|0|1063|6535777
it-san-zeno|IT20|San Zeno|45.63|10.73|0|1063|8949381
it-tuili|IT14|Tuili|39.71|8.96|0|1062|2522845
it-castello-di-annone|IT12|Castello di Annone|44.88|8.32|0|1062|3179591
it-campodipietra|IT11|Campodipietra|41.56|14.74|0|1062|3180977
it-pelago|IT16|Pelago|43.77|11.5|0|1061|3171297
it-nave-san-rocco|IT17|Nave San Rocco|46.17|11.11|0|1061|6535801
it-montemarano|IT04|Montemarano|40.91|15|0|1060|3172847
it-castellafiume|IT01|Castellafiume|41.99|13.33|0|1059|3179665
it-vische|IT12|Vische|45.34|7.94|0|1057|6535428
it-laurino|IT04|Laurino|40.34|15.34|0|1056|3175032
it-san-potito-ultra|IT04|San Potito Ultra|40.93|14.87|0|1055|3167795
it-pescocostanzo|IT01|Pescocostanzo|41.89|14.07|0|1055|3171136
it-limone-piemonte|IT12|Limone Piemonte|44.2|7.58|0|1054|3174711
it-casalromano|IT09|Casalromano|45.2|10.37|0|1054|3180167
it-agosta|IT07|Agosta|41.98|13.03|0|1054|3183419
it-bettola-09|IT09|Bettola|45.33|9.02|0|1052|8949386
it-naso|IT15|Naso|38.12|14.79|0|1051|2524020
it-monteroduni|IT11|Monteroduni|41.52|14.18|0|1049|3172779
it-gerano|IT07|Gerano|41.93|12.99|0|1049|3176198
it-appignano-del-tronto|IT10|Appignano del Tronto|42.9|13.66|0|1049|3182962
pl-goraj|PL75|Goraj|50.72|22.67|0|1048|771876
it-borgoforte|IT09|Borgoforte|45.05|10.75|0|1048|3181802
it-berceto|IT05|Berceto|44.51|9.99|0|1048|3182172
it-torricella-01|IT01|Torricella|42.66|13.66|0|1046|3165396
it-san-valentino-in-abruzzo-citeriore|IT01|San Valentino in Abruzzo Citeriore|42.23|13.99|0|1046|3167220
it-pontelandolfo|IT04|Pontelandolfo|41.29|14.69|0|1046|3170252
it-borgo-di-terzo|IT09|Borgo di Terzo|45.72|9.89|0|1046|3181804
it-amatrice|IT07|Amatrice|42.63|13.3|0|1046|3183121
pl-komarow-osada|PL75|Komarów-Osada|50.63|23.48|0|1044|768341
it-gerace|IT03|Gerace|38.27|16.22|0|1043|2524643
it-godiasco|IT09|Godiasco|44.9|9.06|0|1043|3176019
it-farigliano|IT12|Farigliano|44.51|7.91|0|1043|6535462
it-quargnento|IT12|Quargnento|44.95|8.49|0|1042|3169716
it-margarita|IT12|Margarita|44.4|7.68|0|1042|3173963
it-caramanico-terme|IT01|Caramanico Terme|42.16|14|0|1042|3180593
pl-wawolnica|PL75|Wąwolnica|51.29|22.15|0|1041|756091
it-santo-stefano-di-rogliano|IT03|Santo Stefano di Rogliano|39.19|16.32|0|1041|2523249
it-corno-giovine|IT09|Corno Giovine|45.13|9.76|0|1041|3178045
it-arba|IT06|Arba|46.15|12.79|0|1041|3182927
pl-dzialoszyce|PL84|Działoszyce|50.37|20.35|0|1040|772747
it-camerata-picena|IT10|Camerata Picena|43.58|13.35|0|1040|3181098
it-settingiano|IT03|Settingiano|38.91|16.51|0|1040|6535654
it-ferrera-erbognone|IT09|Ferrera Erbognone|45.11|8.86|0|1039|3177079
it-pugliano|IT04|Pugliano|40.68|14.95|0|1039|8949399
it-castell-alfero|IT12|Castell'Alfero|44.99|8.22|0|1038|3179663
it-inarzo|IT09|Inarzo|45.79|8.74|0|1038|6535107
it-strada-16|IT16|Strada|43.74|11.71|0|1038|8949400
it-buggerru|IT14|Buggerru|39.4|8.4|0|1037|2525491
pl-turobin|PL75|Turobin|50.82|22.74|0|1036|756577
it-vigo-di-fassa|IT17|Vigo di Fassa|46.42|11.67|0|1036|3164330
it-quincinetto|IT12|Quincinetto|45.56|7.81|0|1036|3169668
it-poggio-picenze|IT01|Poggio Picenze|42.32|13.54|0|1036|3170450
it-masi|IT20|Masi|45.11|11.49|0|1036|6535593
it-zeddiani|IT14|Zeddiani|39.99|8.6|0|1035|2522685
it-terricciola|IT16|Terricciola|43.53|10.68|0|1035|3165742
it-agrate|IT12|Agrate|45.68|8.56|0|1035|8949402
it-lari|IT16|Lari|43.57|10.59|0|1033|3175108
it-gorgoglione|IT02|Gorgoglione|40.4|16.14|0|1033|3175994
pl-nowy-korczyn|PL84|Nowy Korczyn|50.3|20.81|0|1032|763545
it-domicella|IT04|Domicella|40.88|14.59|0|1032|3177537
it-colturano|IT09|Colturano|45.38|9.33|0|1032|3178253
it-san-maurizio-12|IT12|San Maurizio|45.6|8.29|0|1032|8949406
it-vaccarizzo-albanese|IT03|Vaccarizzo Albanese|39.59|16.43|0|1030|2522812
it-pianello-del-lario|IT09|Pianello del Lario|46.1|9.28|0|1030|6534480
pl-jozefow-nad-wisla|PL75|Józefów nad Wisłą|51.04|21.83|0|1029|770001
it-azeglio|IT12|Azeglio|45.42|7.99|0|1029|3182615
it-santa-domenica-vittoria|IT15|Santa Domenica Vittoria|37.92|14.96|0|1028|2523354
it-fabro|IT18|Fabro|42.87|12.02|0|1028|3177313
it-calozzo|IT09|Calozzo|46.1|9.28|0|1028|8949408
it-stravignino|IT09|Stravignino|45.77|10.24|0|1028|8949409
it-volpedo|IT12|Volpedo|44.89|8.99|0|1027|3163977
it-san-ginesio|IT10|San Ginesio|43.11|13.32|0|1027|3168318
it-piateda-centro|IT09|Piateda Centro|46.16|9.93|0|1027|3170916
it-niella-tanaro|IT12|Niella Tanaro|44.41|7.93|0|1027|6534365
it-caselle-landi|IT09|Caselle Landi|45.1|9.8|0|1027|6535709
it-colle-isarco|IT17|Colle Isarco|46.94|11.44|0|1026|3178386
it-cavareno|IT17|Cavareno|46.41|11.14|0|1026|3179299
it-casalbuono|IT04|Casalbuono|40.21|15.69|0|1026|3180243
it-candida|IT04|Candida|40.94|14.87|0|1026|3180865
it-magre-sulla-strada-del-vino|IT17|Magrè sulla Strada del Vino|46.29|11.21|0|1026|6534781
it-cervarese-santa-croce|IT20|Cervarese Santa Croce|45.42|11.69|0|1026|6535592
it-la-place|IT19|La Place|45.65|7.68|0|1026|8949410
it-portovenere|IT08|Portovenere|44.05|9.83|0|1025|3170065
it-bultei|IT14|Bultei|40.46|9.06|0|1025|3181415
it-bassano-in-teverina|IT07|Bassano in Teverina|42.46|12.31|0|1025|3182296
it-felonica|IT09|Felonica|44.98|11.35|0|1025|6535242
it-veruno|IT12|Veruno|45.69|8.53|0|1025|6535289
pl-czastary|PL74|Czastary|51.26|18.32|0|1024|3101089
it-episcopia|IT02|Episcopia|40.07|16.1|0|1024|3177377
it-casole-d-elsa|IT16|Casole d'Elsa|43.34|11.05|0|1024|3179829
pl-kowala|PL78|Kowala|51.33|21.07|0|1023|767891
it-zeme|IT09|Zeme|45.2|8.67|0|1023|3163893
it-cervesina|IT09|Cervesina|45.06|9.02|0|1023|3179000
it-castelletto-di-branduzzo|IT09|Castelletto di Branduzzo|45.07|9.1|0|1023|6534756
pl-kozlow|PL77|Kozłów|50.48|20.02|0|1021|767781
it-torre-de-picenardi|IT09|Torre de' Picenardi|45.14|10.29|0|1021|3165452
it-sesto-al-reghena|IT06|Sesto al Reghena|45.85|12.81|0|1021|3166605
it-cervo|IT08|Cervo|43.93|8.12|0|1021|3178987
it-bonnanaro|IT14|Bonnanaro|40.53|8.76|0|1021|3181880
it-moscufo|IT01|Moscufo|42.43|14.05|0|1020|3172530
it-carlantino|IT13|Carlantino|41.59|14.98|0|1020|3180501
it-terravecchia|IT03|Terravecchia|39.47|16.95|0|1019|2522950
pl-parchowo|PL82|Parchowo|54.21|17.67|0|1019|3089461
it-desana|IT12|Desana|45.27|8.36|0|1019|3177615
it-attimis|IT06|Attimis|46.19|13.31|0|1019|3182692
it-ripalta-arpina|IT09|Ripalta Arpina|45.3|9.73|0|1019|6534609
it-montecchio-precalcino|IT20|Montecchio Precalcino|45.67|11.56|0|1019|6535009
it-briona|IT12|Briona|45.54|8.48|0|1018|6535285
it-pressana|IT20|Pressana|45.28|11.41|0|1017|3169841
pl-pierzchnica|PL84|Pierzchnica|50.7|20.75|0|1016|762275
it-davoli|IT03|Davoli|38.65|16.49|0|1016|2524866
it-mosso-santa-maria|IT12|Mosso Santa Maria|45.65|8.14|0|1016|3172522
it-castelpoto|IT04|Castelpoto|41.14|14.7|0|1016|3179504
it-domus-de-maria|IT14|Domus de Maria|38.94|8.86|0|1015|2524842
it-redavalle|IT09|Redavalle|45.04|9.2|0|1015|6534579
it-castiglione-cosentino|IT03|Castiglione Cosentino|39.35|16.29|0|1014|2525080
pl-sieroszewice|PL86|Sieroszewice|51.63|17.97|0|1014|3085945
it-san-pietro-mussolino|IT20|San Pietro Mussolino|45.58|11.26|0|1014|3172413
it-marsia|IT10|Marsia|42.86|13.48|0|1014|3173868
it-azzano|IT09|Azzano|45.98|9.2|0|1014|8949417
it-gessopalena|IT01|Gessopalena|42.06|14.27|0|1013|3176179
it-moncrivello|IT12|Moncrivello|45.33|8|0|1013|6535830
pl-radomin|PL73|Radomin|53.09|19.19|0|1012|3087499
pl-osiek-82|PL82|Osiek|53.72|18.49|0|1012|3089904
pl-lubiewo|PL73|Lubiewo|53.47|18.03|0|1012|3092938
pl-jastrzebia-78|PL78|Jastrzębia|51.5|21.24|0|1011|770269
it-san-giuliano-di-puglia|IT11|San Giuliano di Puglia|41.69|14.96|0|1011|3168223
it-monforte-d-alba|IT12|Monforte d'Alba|44.58|7.97|0|1010|3173149
it-foiano-di-val-fortore|IT04|Foiano di Val Fortore|41.35|14.98|0|1010|3176859
it-cusano-mutri|IT04|Cusano Mutri|41.34|14.51|0|1010|3177663
it-pieve-torina|IT10|Pieve Torina|43.04|13.05|0|1009|3170730
it-ortelle|IT13|Ortelle|40.03|18.39|0|1009|3171896
it-musso|IT09|Musso|46.11|9.27|0|1009|3172414
it-castelcivita|IT04|Castelcivita|40.49|15.23|0|1007|3179729
it-lombriasco|IT12|Lombriasco|44.84|7.64|0|1007|6535808
it-case-nuove|IT09|Case Nuove|45.61|10.39|0|1006|8949426
it-caprie|IT12|Caprie|45.12|7.33|0|1005|3180621
it-andalo|IT17|Andalo|46.17|11|0|1005|3183082
it-tresnuraghes|IT14|Tresnuraghes|40.25|8.52|0|1004|3165217
it-tredozio|IT05|Tredozio|44.08|11.74|0|1004|3165268
it-piacenza-d-adige|IT20|Piacenza d'Adige|45.13|11.54|0|1004|3171056
it-vigano-san-martino|IT09|Vigano San Martino|45.73|9.9|0|1004|6534526
it-carlopoli|IT03|Carlopoli|39.05|16.45|0|1003|2525347
it-cannalonga|IT04|Cannalonga|40.24|15.29|0|1002|3180827
it-joppolo-giancaxio|IT15|Joppolo Giancaxio|37.39|13.56|0|1001|2524506
it-solto-collina|IT09|Solto Collina|45.78|10.03|0|1001|3166413
it-canazei|IT17|Canazei|46.48|11.77|0|1001|3180883
it-villanova-canavese|IT12|Villanova Canavese|45.24|7.55|0|1001|6535427
pl-zaleszany|PL80|Zaleszany|50.65|21.89|0|1000|753943
pl-wilga|PL78|Wilga|51.85|21.38|0|1000|755692
pl-tarnawatka|PL75|Tarnawatka|50.53|23.4|0|1000|757044
pl-strawczyn|PL84|Strawczyn|50.94|20.42|0|1000|758090
pl-siennica-rozana|PL75|Siennica Różana|51|23.32|0|1000|760254
pl-orly|PL80|Orły|49.87|22.8|0|1000|763069
pl-lapanow|PL77|Łapanów|49.87|20.29|0|1000|766795
pl-krasne-78|PL78|Krasne|52.92|20.97|0|1000|767647
pl-janowiec|PL75|Janowiec|51.32|21.89|0|1000|770441
pl-gluchow-74|PL74|Głuchów|51.78|20.08|0|1000|772066
pl-firlej|PL75|Firlej|51.56|22.51|0|1000|772518
pl-cieladz|PL74|Cielądz|51.72|20.34|0|1000|774186
pl-bircza|PL80|Bircza|49.69|22.48|0|1000|775908
pl-powidz|PL86|Powidz|52.41|17.92|0|1000|3088192
pl-kolsko|PL76|Kolsko|51.96|15.96|0|1000|3095417
pl-jordanow-slaski|PL72|Jordanów Śląski|50.86|16.87|0|1000|3097104
pl-dlutow|PL74|Dłutów|51.56|19.39|0|1000|3100417
it-villanova-05b|IT05|Villanova|45.03|10|0|1000|3164175
it-la-morra|IT12|La Morra|44.64|7.93|0|1000|3175184
it-enemonzo-quinis|IT06|Enemonzo-Quinis|46.41|12.88|0|1000|3177392$towns$, E'\n') as line) as lines;

analyze public.towns;
