# Interface language review (first drafts)

Spanish, Hindi, Tamil, French, German, Italian, Portuguese, Dutch, Swedish, Polish, Turkish and Indonesian are first drafts written without a native speaker. Each list names the wording that most needs a check.

Note: the delete-account confirmation word stays DELETE in every language, because AccountScreen compares the typed text to DELETE.

## Spanish (es.json)

- `rooms.*` ("party"): translated as "fiesta" (tabs.rooms "Fiesta", rooms.rules.title "Reglas de la fiesta"). Check it feels like a voice room, not a literal party; alternative "sala".
- `rooms.action.cohost` / `uncohost`: "Hacer coanfitrión" / "Quitar coanfitrión".
- `rooms.hand.raise`: "Levantar la mano" (raise hand for a seat).
- `me.account.hibernate`: "Hibernar cuenta" (hide until next sign-in). Alternative "Desactivar cuenta".
- `me.account.deleteInfoStep`: 30-day deletion text, "se borra para siempre a los 30 días".
- `rooms.rules.r1`..`r5`, `rules.outro`: safety rules, informal "tú" with "esperad vuestro turno" (r5, mixed plural).
- `rooms.new.openNote` and `voiceNote`: network address ("dirección de red") privacy disclosure.
- `rooms.preview.networkNote`: same disclosure, "dirección de red".
- `errors.BLOCKED` / `BLOCKED_PAIR`: "uno de los dos bloqueó al otro".
- `errors.SELF_LIKE`: "No puedes darte me gusta a ti mismo." Check gender-neutral phrasing of "a ti mismo".
- `other.reason.underage`: "Usuario menor de edad".
- `calls.followToCall` / `chat.followToCall`: "Seguíos para poder llamaros" (plural informal, vosotros).
- `chat.lastSeen.*`: shortened to "últ. vez hace N h" for space; check it fits.
- `moments.sheets.blockBody`: long block explanation, check naturalness.
- `_many` plural keys added with the same text as `_other`; `pins.limitNote_many` uses "de personas".

## Hindi (hi.json)

- rooms.* / tabs.rooms: "Party" -> "पार्टी" (feature name, kept as loanword; check it reads as a voice room, not a celebration).
- rooms.rules.r1-r5, rooms.rules.intro/outro: rules text; "No sexual talk" -> "अश्लील बातें नहीं", "bullying" kept as "बुलिंग".
- errors.BLOCKED / BLOCKED_PAIR: "आप में से एक ने दूसरे को ब्लॉक किया है, इसलिए यह नहीं हो सकता।"
- other.reason.underage: "नाबालिग यूज़र" (safety report reason).
- moments.menu.reason.sexual / sheets.reason.sexual: "अश्लील कंटेंट".
- me.account.hibernate*: "हाइबरनेट करें" kept as loanword; may want "अकाउंट अस्थायी रूप से बंद करें".
- me.account.deleteInfoStep: 30-day deletion text, check clarity and tone.
- gender.none: "बताना नहीं चाहता/चाहती" (slash form used to avoid gendered verb; check).
- language.learning / language.speak / profile.iSpeak / profile.iLearn: "मैं सीख रहा/रही हूँ", "बोलता/बोलती हूँ" (gender-neutral slash forms; check fit on buttons).
- moments.* "Moments" -> "मोमेंट्स" (feature name, transliterated; tabs.moments).
- calls.accept / calls.decline: "उठाएँ" / "काटें" (everyday phone wording); calls.minimise "कॉल छोटी करें".
- rooms.hand.raise / lower: "हाथ उठाएँ" / "हाथ नीचे करें" (raise-hand feature).
- me.privacy.readReceipts / readReceiptsInfo: "रीड रिसीट", "ब्लू टिक".
- nav.talking_*: "{{names}} बोल रहे हैं" (same form for one and many; verify agreement with a single name).
- rooms.new.openNote / voiceNote: network-address privacy wording ("नेटवर्क पता").

## Tamil (ta.json)

- `rooms.rules.*` (r1-r5, outro): safety and rules text. Used formal "-வேண்டாம்" imperatives; check the tone and the word for bullying/hate (மிரட்டல், வெறுப்பு).
- `errors.BLOCKED` / `errors.BLOCKED_PAIR`: "தடுத்ததால் இதைச் செய்ய முடியாது" for block. Check "தடு" is the natural word for Block.
- `me.account.deleteInfoStep` / `me.account.hibernateInfo*`: "Hibernate" became "உறக்கத்தில் வை" (put to sleep). Check this is understood as hide-account.
- `me.privacy.readReceiptsInfo` and `me.privacy.readReceipts`: "படித்த அறிகுறி" and "நீல டிக்". Check wording.
- `home.gender.other`: "பைனரி அல்லாதவர்" for Non-binary. Check this term.
- `rooms.action.cohost` / `rooms.action.uncohost`: "cohost" kept as a loanword. Check if a Tamil word is preferred.
- `rooms.hand.raise` / `rooms.hand.lower`: "கையை உயர்த்து / இறக்கு". Check it reads as raise-a-hand to speak.
- `rooms.action.muteLock` and `rooms.action.unlockUnmute`: "ஒலியடக்கி பூட்டு" and "பூட்டை நீக்கி ஒலியிடு". "ஒலியிடு" for unmute may sound odd.
- `rooms.new.openNote` and `rooms.new.voiceNote`: network address (IP) privacy text, "நெட்வொர்க் முகவரி". Check clarity.
- `moments.sheets.blockBody`: long block explanation. Check it reads naturally.
- `moments.ago.*`: abbreviations "நா / ம / நிமி / வா" (day/hour/min/week). Check they are common and short.
- `chat.reaction.thumbs_up`: "சூப்பர்" instead of a literal thumbs up. `chat.lastSeen.*`: "கடைசியாக பார்த்தது".
- `pins.limitNote_one/_other`: "நபர்" / "பேர்" for person/people.
- `nav.talking_one/_other`: "பேசுகிறார் / பேசுகிறார்கள்". Check agreement with {{names}}.
- Kept in English letters on purpose: Talkin, Google, Meta, About, Settings, Home, Chats, Moments, Party, Follow/Following, Followers, Reviews, Privacy, Filters, DELETE, LIVE.

## French (fr.json)

- `rooms.*` ("party"): translated as "salon" (`tabs.rooms` "Salon", `rooms.rules.title` "Règles du salon"). Check it reads as a voice room; alternatives "soirée" or "room".
- `rooms.action.cohost` / `uncohost`: "Nommer co-hôte" / "Retirer co-hôte". "Hôte" for host; alternative "animateur".
- `rooms.hand.raise`: "Lever la main" (raise hand for a seat).
- `me.account.hibernate`: "Mettre en veille" (hide until next sign-in). Alternative "Désactiver le compte".
- `me.account.deleteInfoStep`: 30-day deletion text, "supprimé définitivement après 30 jours".
- `rooms.rules.r1`..`r5`, `rules.outro`: safety rules in informal "tu".
- `rooms.new.openNote`, `rooms.new.voiceNote`, `rooms.preview.networkNote`: network address ("adresse réseau") privacy disclosure.
- `errors.BLOCKED` / `BLOCKED_PAIR`: "l'un de vous a bloqué l'autre".
- `errors.SELF_LIKE`: "Tu ne peux pas liker ton propre profil." Check "liker" vs "aimer".
- `other.reason.underage`: "Utilisateur mineur".
- `calls.followToCall` / `chat.followToCall`: "Suivez-vous pour vous appeler" (plural imperative, since it addresses both people).
- `chat.lastSeen.*`: "vu(e) il y a N h" with the inclusive "(e)" for space and gender neutrality; check it fits and whether native users accept "(e)".
- `moments.card.like` / `other.like`: "J'aime" (Facebook-style). `moments.card.unlike`: "Je n'aime plus".
- `moments.sheets.blockBody`: long block explanation, check naturalness.
- Gendered forms use "(e)" in `rooms.sys.*`, `rooms.blocked`, `chats.pinned`, `other.blocked`; native speaker may prefer rephrasing.
- `_many` plural keys repeat the `_other` text (fr plural categories: one, many, other).
- Kept in English on purpose: "Talkin", "Google", "Meta", "DELETE" (`me.account.typeDelete`), "Chat"/"Chats", "Wow", "Spam", "Tech", "Fitness", "Anime", "Business", "LIVE", "Auto".

## German (de.json)

- `rooms.*` ("party"): kept as "Party" (tabs.rooms "Party", `rooms.rules.title` "Party-Regeln", plural "Partys"). Check it reads as a voice room; alternative "Raum" / "Sprachraum".
- `rooms.action.cohost` / `uncohost`: "Zum Co-Host machen" / "Co-Host entfernen". "Host" is used throughout (also `rooms.waitingHost`); alternative "Gastgeber:in".
- `rooms.hand.raise`: "Hand heben" / "Hand senken" (raise hand for a seat).
- `rooms.join.join`: "Rein" as a short button next to "Voll" and "Zuschauen"; alternative "Beitreten" (longer).
- `rooms.bar.leave` / `rooms.leave`: "Gehen" for a short button; alternative "Verlassen".
- `me.account.hibernate`: "Konto pausieren" (hide until next sign-in). Alternative "Konto deaktivieren".
- `me.account.deleteInfoStep`: 30-day deletion text, "nach 30 Tagen endgültig weg".
- `rooms.rules.r1`..`r5`, `rules.outro`: safety rules, informal "du"; r5 "lasst euch ausreden" switches to plural.
- `rooms.new.openNote` and `voiceNote`, `rooms.preview.networkNote`: network address ("Netzwerkadresse") privacy disclosure.
- `errors.BLOCKED` / `BLOCKED_PAIR`: "einer von euch den anderen blockiert hat".
- `errors.NOT_AUTHOR`: "Das kann nur der Autor oder die Autorin." Check gender wording.
- `errors.SELF_LIKE`: "Du kannst dich nicht selbst liken." Check "liken" vs "Gefällt mir".
- `other.reason.underage`: "Minderjährige Person".
- `chat.write.typeBelow`: "Schreib unten, wir übersetzen ins {{language}}". The language name has no case, so "ins Englisch" may sound odd; alternative "nach {{language}}".
- `chat.lastSeen.*`: "zuletzt online vor N Std./Min."; `me.privacy.lastSeen` shortened to "Zuletzt online" (English also says "and online"). Check it fits.
- `calls.followToCall` / `chat.followToCall`: "Folgt euch gegenseitig, um anzurufen" (plural informal).
- `moments.tabs.following` / `people.following`: "Folge ich" as a short chip; `home.gender.other` "Nicht-binär" vs `gender.other` "Divers".
- Kept in English on purpose: Talkin, Google, Meta, `DELETE` (in `me.account.typeDelete`), Anime, Business, Fitness, Gaming, Feedback, Follower, Likes, "Auto".

## Italian (it.json)

- `rooms.*` ("party"): translated as "stanza" (`tabs.rooms` "Stanze", `rooms.rules.title` "Regole della stanza"). Check it feels like a voice room; alternatives "party" (kept English) or "sala".
- `rooms.action.cohost` / `uncohost`: "Rendi co-host" / "Togli co-host". "host" is kept English; alternative "organizzatore".
- `rooms.hand.raise`: "Alza la mano" (raise hand for a seat).
- `me.account.hibernate`: "Sospendi account" (hide until next sign-in). Alternative "Disattiva account".
- `me.account.deleteInfoStep`: 30-day deletion text, "eliminato per sempre dopo 30 giorni".
- `rooms.rules.r1`..`r5`, `rooms.rules.outro`: safety rules, informal "tu"; "bannato" in outro, alternative "escluso".
- `rooms.new.openNote`, `rooms.new.voiceNote`, `rooms.preview.networkNote`: network address disclosure, "indirizzo di rete".
- `errors.BLOCKED` / `BLOCKED_PAIR`: "uno di voi ha bloccato l'altro".
- `errors.SELF_LIKE`: "Non puoi mettere mi piace a te stesso." Masculine "stesso" is generic; `errors.REMOVED`, `rooms.end.removedTitle` ("rimosso") and `rooms.sys.joined` ("entrato") also use the masculine default.
- `calls.followToCall` / `chat.followToCall`: "Seguitevi per chiamare" (plural imperative, short for the button).
- `chat.lastSeen.*`: "ultimo accesso N h fa" / "N min fa"; check it fits the header.
- `chat.reaction.thumbs_up`: "Mi piace"; `moments.card.like` also "Mi piace".
- `chats.pin` / `unpin`: "Fissa" / "Rimuovi"; check "Rimuovi" is clear as the opposite of pinning.
- `moments.tabs.lang`: "Mie lingue", shortened for the tab width.
- `moments.ago.week_*`: "sett." abbreviation; `moments.ago.day_*`: "g".
- Kept in English on purpose: Talkin, Google, Meta, DELETE (`me.account.typeDelete`), "host", "follower", "online", "live", "feedback", "Wow", "Home", "Chat", "Anime", "Fitness", "Spam".

## Portuguese (pt.json)

- `rooms.*` / `tabs.rooms` ("party"): translated as "festa" ("Festa", "Regras da festa"). Check it reads as a voice room and not a celebration; alternative "sala" ("Salas").
- `rooms.action.cohost` / `uncohost`: "Tornar coanfitrião" / "Remover coanfitrião". Masculine generic form; check.
- `rooms.hand.raise` / `lower`: "Levantar a mão" / "Baixar a mão" (ask for a seat).
- `rooms.action.muteLock` / `unlockUnmute`: "Silenciar e travar" / "Destravar e ativar som". Check "travar".
- `rooms.seat`: "Dar lugar a {{name}}" (host gives a seat). Alternative "Colocar {{name}} no palco".
- `me.account.hibernate*`: "Pausar conta" (hide until next sign-in). Alternative "Desativar conta".
- `me.account.deleteInfoStep` / `hibernateInfo`: 30-day deletion text, "apagado para sempre após 30 dias". Check clarity.
- `me.privacy.readReceiptsInfo`: "tiques azuis" for blue ticks. Check the usual Brazilian wording ("checks azuis").
- `errors.BLOCKED` / `BLOCKED_PAIR`: "um de vocês bloqueou o outro".
- `errors.SELF_LIKE` / `SELF_REVIEW` / `CANNOT_REPORT_OWN`: "a si mesmo". Check gender-neutral phrasing.
- `rooms.rules.r1`..`r5`, `rooms.rules.outro`: safety rules; "papo sexual" for sexual talk, "bullying" kept.
- `rooms.new.openNote` / `voiceNote` / `rooms.preview.networkNote`: network address ("endereço da sua rede") privacy disclosure.
- `other.reason.underage`: "Usuário menor de idade".
- `calls.accept` / `decline`: "Atender" / "Recusar" (everyday phone wording).
- `moments.ago.week_*`: "sem" (abbreviation of semana). Plural `_many` repeats `_other`.
- Kept in English on purpose: Talkin, Google, Meta, `DELETE` (me.account.typeDelete), "online", "Feedback", "Anime", "Fitness", "Pets", "Spam", "Wi-Fi", "bullying", "Auto" (me.translation.auto), "Games".

## Dutch (nl.json)

- `rooms.*` ("party"): translated as "room" (`tabs.rooms` "Room", `rooms.rules.title` "Roomregels"). Common loanword for voice rooms; alternatives "gesprek" or "praatgroep".
- `tabs.me` / `me.title`: "Ik". Alternative "Profiel".
- `moments.tabs.following` / `people.following` / `rooms.follow.following`: "Volgt" (not "Volgend", which reads as "next"). Alternative "Gevolgd".
- `calls.accept` / `calls.end`: "Opnemen" / "Ophangen" (answer / hang up). Check this feels right on the incoming-call screen.
- `me.account.hibernate`: "Account pauzeren" (hidden until next sign-in). Alternative "Account deactiveren".
- `me.account.deleteInfoStep`: 30-day deletion text, "verdwijnt na 30 dagen voorgoed".
- `rooms.action.cohost` / `uncohost`: "Cohost maken" / "Cohost verwijderen". Alternative "Medehost".
- `rooms.hand.raise`: "Hand opsteken" (raise hand for a seat).
- `rooms.rules.r1`..`r5`, `rules.outro`: safety rules; r5 "laat elkaar uitpraten" for "take turns". `r2` "seksuele praat" may read stiff; alternative "seksueel getinte opmerkingen".
- `rooms.new.openNote`, `voiceNote`, `preview.networkNote`: network address disclosure, "netwerkadres".
- `errors.SELF_LIKE`: "Je kunt jezelf niet liken." Gender neutral.
- `errors.MUTED` / `rooms.ph.muted`: "Je staat op mute." Colloquial; alternative "Je bent gedempt".
- `chat.lastSeen.*`: shortened to "{{count}} u geleden gezien" for space. Check the fit and that it reads well.
- `other.reason.underage`: "Minderjarige gebruiker".
- `chat.translateKind.About`: "Over mij vertalen" (About = profile bio).
- Kept in English on purpose: Talkin, Google, Meta, DELETE, Home, Chat(s), Tech, Fitness, Anime, Auto, Feedback, Privacy, Filters, Online/online, Live, Wow, Review(s), Like/Unlike as "liken/unliken", "mute", "host", "cohost", "Max.".

## Swedish (sv.json)

- `rooms.*` ("party"): kept the loanword "party" (neuter: "partyt", plural "partyn"; tab `tabs.rooms` "Party", `rooms.rules.title` "Partyregler"). Alternative "rum" or "fest". Check it reads as a voice room.
- `moments.*` / `tabs.moments`: "Ögonblick" (9 letters vs 7 in English, tab label may be tight). Alternative "Inlägg" or the loanword "Moments".
- `rooms.action.cohost` / `uncohost`: "Gör till medvärd" / "Ta bort medvärd".
- `rooms.hand.raise`: "Räck upp handen" (raise hand for a seat).
- `me.account.hibernate`: "Pausa konto" (hide until next sign-in). Alternative "Vila konto" or "Inaktivera konto".
- `me.account.deleteInfoStep`: 30-day deletion text, "raderas för alltid efter 30 dagar".
- `rooms.rules.r1`..`r5`, `rules.outro`: safety rules, informal "du"; `r3` "tiggeri om pengar" may be too blunt, alternative "att be om pengar".
- `rooms.rules.gotIt`: "Uppfattat". Alternative "Okej".
- `rooms.new.openNote` and `voiceNote`: "nätverksadress" privacy disclosure; alternative "IP-adress".
- `rooms.preview.networkNote`: same disclosure.
- `errors.BLOCKED` / `BLOCKED_PAIR`: "någon av er har blockerat den andra".
- `errors.MUTED`, `calls.mute`: "Du är avstängd." and "Ljud av" (mic mute vs. "Tysta"). Check wording for microphone mute.
- `chat.lastSeen.*`: "senast sedd för N tim/min sedan", long; check it fits. Shorter alternative "sedd för N tim sedan". Gender-neutral "sedd" may need "senast online".
- `calls.accept`: "Svara" (answer call) rather than "Godkänn"; `rooms.action.accept` uses "Godkänn".
- `home.gender.title`: "Kön"; `gender.none` "Vill helst inte säga".
- Kept in English on purpose: Talkin, Google, Meta, `DELETE`, "Wow", "online", "Online", "LIVE", "Auto", "Feedback", "Anime", "spam"/"Spam".

## Polish (pl.json)

- `rooms.*` ("party"): translated as "pokój" (`tabs.rooms` "Pokój", `rooms.rules.title` "Zasady pokoju"). Check it feels like a voice room people join; alternatives "impreza" (too literal) or "rozmowa".
- `rooms.action.cohost` / `uncohost`: "Mianuj współgospodarzem" / "Odbierz współgospodarza". "Gospodarz" for host; check it is not too formal.
- `rooms.hand.raise`: "Podnieś rękę" (raise hand for a seat).
- `rooms.seat`: "Posadź: {{name}}" (give a seat to someone). Alternative "Daj miejsce: {{name}}".
- `me.account.hibernate`: "Uśpij konto" (hide until next sign-in). Alternative "Dezaktywuj konto".
- `me.account.deleteInfoStep`: 30-day deletion text, "zostanie usunięty na zawsze" after 30 days.
- `rooms.rules.r1`..`r5`, `rules.outro`: safety rules in informal "ty"; r5 "mówcie po kolei" (plural imperative).
- `rooms.new.openNote`, `voiceNote`, `rooms.preview.networkNote`: network address privacy disclosure, "adres sieciowy".
- `errors.BLOCKED` / `BLOCKED_PAIR`: "jedno z was zablokowało drugie".
- Gender forms: Polish needs gender for adjectives and past verbs. Where unknown I used neutral wording or "miły(-a)", "wyciszony(-a)", "mógł(-a)" (`rooms.rules.card`, `rooms.ph.muted`, `rooms.micAsk.text`, `rooms.micDenied.text`, `rooms.mutedCard.text`, `rooms.end.blockedNote`). `errors.MUTED` uses masculine "Jesteś wyciszony." Check whether a gender-neutral rewrite is preferred.
- `calls.followToCall` / `chat.followToCall`: "Obserwujcie się, by dzwonić" (plural informal).
- `chat.lastSeen.*`: "ostatnio N godz. temu" / "N min temu"; `date` and `yesterday` read "ostatnio …". Check it fits and the date format reads well.
- `other.followBack`: "Zaobserwuj też"; `other.mutual`: "Wzajemnie". Check short labels fit buttons.
- `moments.ago.*`: "d", "h", "min", "tyg." abbreviations, same text in all plural forms.
- `moments.sheets.blockBody`: "Użytkownik {{name}}" may sound odd before a name; check wording.
- Kept in English on purpose: Talkin, Google, Meta, `DELETE` (me.account.typeDelete), "Wow", "online"/"Online", "Auto", "Anime", "Fitness", emoji/number patterns like `{{count}}/10`.

## Turkish (tr.json)

- `rooms.*` / `tabs.rooms` ("party"): translated as "Oda" ("Parti" also means a political party in Turkish, so it was avoided). Check it reads as a voice room; alternative "Sohbet odası" (too long for the tab).
- `rooms.action.cohost` / `uncohost`: "Yardımcı yap" / "Yardımcılığı kaldır". Alternative "Eş sahip".
- `rooms.hand.raise`: "El kaldır" (raise hand for a seat).
- `rooms.list.host`: "· sahibi {{name}}" and "Oda sahibi" for the host; alternative "ev sahibi".
- `me.account.hibernate`: "Hesabı dondur" (hide until next sign-in). Alternative "Hesabı askıya al".
- `me.account.deleteInfoStep`: 30-day deletion text, "30 gün sonra kalıcı olarak silinir".
- `me.progress`: "Profil %{{percent}} tamam" (Turkish puts % before the number).
- `rooms.rules.r1`..`r5`, `rules.outro`: safety rules, informal "sen" with imperative "sırayla konuş".
- `rooms.new.openNote` and `voiceNote`, `rooms.preview.networkNote`: network address ("ağ adresi") privacy disclosure.
- `errors.BLOCKED` / `BLOCKED_PAIR`: "Biriniz diğerini engellediği için bunu yapamazsın."
- `errors.SELF_LIKE`: "Kendini beğenemezsin." Check the tone (it can sound like self-confidence advice); alternative "Kendi profilini beğenemezsin."
- `other.reason.underage`: "Reşit olmayan kullanıcı".
- `calls.followToCall` / `chat.followToCall`: "Aramak için birbirinizi takip edin" (plural informal).
- `chat.lastSeen.*` and `moments.ago.*`: abbreviations "sa", "dk", "g", "hf" for space; check they fit.
- `moments.*` ("moment"): translated as "Anı" (memory); alternative "Paylaşım" (post).
- `language.chip.translate`: "Çevir:" because Turkish puts the target before the verb; check it works with the language shown after it.
- `chat.reaction.thumbs_up`: "Beğen"; `wow`: "Vay".
- Plural keys: `_one` and `_other` carry the same text where Turkish uses a singular noun after a number.
- Kept in English on purpose: Talkin, Google, Meta, `DELETE` (me.account.typeDelete), "Non-binary" (home.gender.other), "Wi-Fi", "Anime", "Fitness".

## Indonesian (id.json)

- `rooms.*` / `tabs.rooms` ("party"): kept as loanword "Party" (rooms.rules.title "Aturan party"). Check it reads as a voice room and not a celebration; alternative "Ruang".
- `rooms.action.unmute` / `rooms.mic.unmute`: "Bunyikan" (unmute) and `unlockUnmute` "Buka kunci dan bunyikan". Alternative "Aktifkan suara".
- `rooms.action.cohost` / `uncohost`: "Jadikan co-host" / "Cabut co-host".
- `rooms.hand.raise` / `lower`: "Angkat tangan" / "Turunkan tangan"; `rooms.seat` "Beri kursi {{name}}" (seat a person). Check "kursi" for a speaking seat.
- `me.account.hibernate*`: "Nonaktifkan akun" for hibernate (hide until next sign-in). Check it is not confused with deleting.
- `me.account.deleteInfoStep`: 30-day deletion text, "terhapus permanen setelah 30 hari".
- `errors.BLOCKED` / `BLOCKED_PAIR`: "salah satu dari kalian memblokir yang lain".
- `errors.SELF_LIKE`: "tidak bisa menyukai dirimu sendiri". Check "menyukai" vs "memberi suka".
- `other.reason.underage`: "Pengguna di bawah umur" (safety report reason).
- `rooms.rules.r1`..`r5`, `outro`: informal "kamu" safety rules; check "perundungan" vs the common "bullying".
- `rooms.new.openNote` / `voiceNote` and `rooms.preview.networkNote`: "alamat jaringan" privacy disclosure for the IP address.
- `moments.sheets.blockBody`: long block explanation; check naturalness.
- `chat.lastSeen.*` and `moments.ago.*`, `people.*Ago`: abbreviations "j" (jam), "mnt", "hr", "mgg"; check they are common and short enough.
- `chat.reaction.thumbs_up`: "Jempol". `chat.tick.delivered` "Sampai" vs `sent` "Terkirim"; check they read as distinct.
- Plural keys: Indonesian has only `_other` (checked with Intl.PluralRules), so no `_one` forms.
- Kept in English on purpose: Talkin, Google, Meta, Email, Online, LIVE, DELETE, Anime, Fashion, Gaming, Travel, Speaker, Wi-Fi, Edit, Intro, Gender, Filter, "chat", "host", "co-host", "Party", "Non-biner" (partly).
