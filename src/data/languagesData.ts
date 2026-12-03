// ULTRA+ Global Language Registry (180+ Languages supported via Google Features)
// Covers World, Regional, and Indigenous Languages across all Continents

export interface SupportedLanguage {
  code: string;
  name: string;
  nativeName: string;
  region: 'popular' | 'europe' | 'asia' | 'africa' | 'americas' | 'middle_east' | 'oceania';
  flag: string;
  isPopular?: boolean;
}

export const SUPPORTED_LANGUAGES: SupportedLanguage[] = [
  // --- Popular / Top Global ---
  { code: 'en', name: 'English', nativeName: 'English', region: 'popular', flag: '🇺🇸', isPopular: true },
  { code: 'es', name: 'Spanish', nativeName: 'Español', region: 'popular', flag: '🇪🇸', isPopular: true },
  { code: 'fr', name: 'French', nativeName: 'Français', region: 'popular', flag: '🇫🇷', isPopular: true },
  { code: 'de', name: 'German', nativeName: 'Deutsch', region: 'popular', flag: '🇩🇪', isPopular: true },
  { code: 'it', name: 'Italian', nativeName: 'Italiano', region: 'popular', flag: '🇮🇹', isPopular: true },
  { code: 'pt', name: 'Portuguese', nativeName: 'Português', region: 'popular', flag: '🇵🇹', isPopular: true },
  { code: 'ru', name: 'Russian', nativeName: 'Русский', region: 'popular', flag: '🇷🇺', isPopular: true },
  { code: 'zh-CN', name: 'Chinese (Simplified)', nativeName: '中文 (简体)', region: 'popular', flag: '🇨🇳', isPopular: true },
  { code: 'zh-TW', name: 'Chinese (Traditional)', nativeName: '中文 (繁體)', region: 'popular', flag: '🇹🇼', isPopular: true },
  { code: 'ja', name: 'Japanese', nativeName: '日本語', region: 'popular', flag: '🇯🇵', isPopular: true },
  { code: 'ko', name: 'Korean', nativeName: '한국어', region: 'popular', flag: '🇰🇷', isPopular: true },
  { code: 'ar', name: 'Arabic', nativeName: 'العربية', region: 'popular', flag: '🇸🇦', isPopular: true },
  { code: 'hi', name: 'Hindi', nativeName: 'हिन्दी', region: 'popular', flag: '🇮🇳', isPopular: true },
  { code: 'bn', name: 'Bengali', nativeName: 'বাংলা', region: 'popular', flag: '🇧🇩', isPopular: true },
  { code: 'tr', name: 'Turkish', nativeName: 'Türkçe', region: 'popular', flag: '🇹🇷', isPopular: true },
  { code: 'vi', name: 'Vietnamese', nativeName: 'Tiếng Việt', region: 'popular', flag: '🇻🇳', isPopular: true },
  { code: 'th', name: 'Thai', nativeName: 'ไทย', region: 'popular', flag: '🇹🇭', isPopular: true },
  { code: 'id', name: 'Indonesian', nativeName: 'Bahasa Indonesia', region: 'popular', flag: '🇮🇩', isPopular: true },
  { code: 'nl', name: 'Dutch', nativeName: 'Nederlands', region: 'popular', flag: '🇳🇱', isPopular: true },
  { code: 'pl', name: 'Polish', nativeName: 'Polski', region: 'popular', flag: '🇵🇱', isPopular: true },
  { code: 'uk', name: 'Ukrainian', nativeName: 'Українська', region: 'popular', flag: '🇺🇦', isPopular: true },
  { code: 'fa', name: 'Persian', nativeName: 'فارسی', region: 'popular', flag: '🇮🇷', isPopular: true },
  { code: 'ur', name: 'Urdu', nativeName: 'اردو', region: 'popular', flag: '🇵🇰', isPopular: true },
  { code: 'tl', name: 'Filipino / Tagalog', nativeName: 'Wikang Filipino', region: 'popular', flag: '🇵🇭', isPopular: true },
  { code: 'sw', name: 'Swahili', nativeName: 'Kiswahili', region: 'popular', flag: '🇰🇪', isPopular: true },
  { code: 'yo', name: 'Yoruba', nativeName: 'Èdè Yorùbá', region: 'popular', flag: '🇳🇬', isPopular: true },
  { code: 'ig', name: 'Igbo', nativeName: 'Asụsụ Igbo', region: 'popular', flag: '🇳🇬', isPopular: true },
  { code: 'ha', name: 'Hausa', nativeName: 'Harshen Hausa', region: 'popular', flag: '🇳🇬', isPopular: true },

  // --- Europe ---
  { code: 'sq', name: 'Albanian', nativeName: 'Shqip', region: 'europe', flag: '🇦🇱' },
  { code: 'eu', name: 'Basque', nativeName: 'Euskara', region: 'europe', flag: '🇪🇸' },
  { code: 'be', name: 'Belarusian', nativeName: 'Беларуская', region: 'europe', flag: '🇧🇾' },
  { code: 'bs', name: 'Bosnian', nativeName: 'Bosanski', region: 'europe', flag: '🇧🇦' },
  { code: 'bg', name: 'Bulgarian', nativeName: 'Български', region: 'europe', flag: '🇧🇬' },
  { code: 'ca', name: 'Catalan', nativeName: 'Català', region: 'europe', flag: '🇪🇸' },
  { code: 'hr', name: 'Croatian', nativeName: 'Hrvatski', region: 'europe', flag: '🇭🇷' },
  { code: 'cs', name: 'Czech', nativeName: 'Čeština', region: 'europe', flag: '🇨🇿' },
  { code: 'da', name: 'Danish', nativeName: 'Dansk', region: 'europe', flag: '🇩🇰' },
  { code: 'et', name: 'Estonian', nativeName: 'Eesti', region: 'europe', flag: '🇪🇪' },
  { code: 'fo', name: 'Faroese', nativeName: 'Føroyskt', region: 'europe', flag: '🇫🇴' },
  { code: 'fi', name: 'Finnish', nativeName: 'Suomi', region: 'europe', flag: '🇫🇮' },
  { code: 'fy', name: 'Frisian (Western)', nativeName: 'Frysk', region: 'europe', flag: '🇳🇱' },
  { code: 'gl', name: 'Galician', nativeName: 'Galego', region: 'europe', flag: '🇪🇸' },
  { code: 'el', name: 'Greek', nativeName: 'Ελληνικά', region: 'europe', flag: '🇬🇷' },
  { code: 'hu', name: 'Hungarian', nativeName: 'Magyar', region: 'europe', flag: '🇭🇺' },
  { code: 'is', name: 'Icelandic', nativeName: 'Íslenska', region: 'europe', flag: '🇮🇸' },
  { code: 'ga', name: 'Irish', nativeName: 'Gaeilge', region: 'europe', flag: '🇮🇪' },
  { code: 'lv', name: 'Latvian', nativeName: 'Latviešu', region: 'europe', flag: '🇱🇻' },
  { code: 'lt', name: 'Lithuanian', nativeName: 'Lietuvių', region: 'europe', flag: '🇱🇹' },
  { code: 'lb', name: 'Luxembourgish', nativeName: 'Lëtzebuergesch', region: 'europe', flag: '🇱🇺' },
  { code: 'mk', name: 'Macedonian', nativeName: 'Македонски', region: 'europe', flag: '🇲🇰' },
  { code: 'mt', name: 'Maltese', nativeName: 'Malti', region: 'europe', flag: '🇲🇹' },
  { code: 'no', name: 'Norwegian', nativeName: 'Norsk', region: 'europe', flag: '🇳🇴' },
  { code: 'ro', name: 'Romanian', nativeName: 'Română', region: 'europe', flag: '🇷🇴' },
  { code: 'gd', name: 'Scots Gaelic', nativeName: 'Gàidhlig', region: 'europe', flag: '🏴󠁧󠁢󠁳󠁣󠁴󠁿' },
  { code: 'sr', name: 'Serbian', nativeName: 'Српски', region: 'europe', flag: '🇷🇸' },
  { code: 'sk', name: 'Slovak', nativeName: 'Slovenčina', region: 'europe', flag: '🇸🇰' },
  { code: 'sl', name: 'Slovenian', nativeName: 'Slovenščina', region: 'europe', flag: '🇸🇮' },
  { code: 'sv', name: 'Swedish', nativeName: 'Svenska', region: 'europe', flag: '🇸🇪' },
  { code: 'cy', name: 'Welsh', nativeName: 'Cymraeg', region: 'europe', flag: '🏴󠁧󠁢󠁷󠁬󠁳󠁿' },
  { code: 'yi', name: 'Yiddish', nativeName: 'ייִדיש', region: 'europe', flag: '🇮🇱' },
  { code: 'la', name: 'Latin', nativeName: 'Latina', region: 'europe', flag: '🇻🇦' },
  { code: 'co', name: 'Corsican', nativeName: 'Corsu', region: 'europe', flag: '🇫🇷' },
  { code: 'eo', name: 'Esperanto', nativeName: 'Esperanto', region: 'europe', flag: '🌐' },

  // --- Asia & Pacific ---
  { code: 'as', name: 'Assamese', nativeName: 'অসমীয়া', region: 'asia', flag: '🇮🇳' },
  { code: 'az', name: 'Azerbaijani', nativeName: 'Azərbaycan', region: 'asia', flag: '🇦🇿' },
  { code: 'bho', name: 'Bhojpuri', nativeName: 'भोजपुरी', region: 'asia', flag: '🇮🇳' },
  { code: 'ceb', name: 'Cebuano', nativeName: 'Sinugboanon', region: 'asia', flag: '🇵🇭' },
  { code: 'doi', name: 'Dogri', nativeName: 'डोगरी', region: 'asia', flag: '🇮🇳' },
  { code: 'dv', name: 'Divehi', nativeName: 'ދިވެހި', region: 'asia', flag: '🇲🇻' },
  { code: 'ka', name: 'Georgian', nativeName: 'ქართული', region: 'asia', flag: '🇬🇪' },
  { code: 'gu', name: 'Gujarati', nativeName: 'ગુજરાતી', region: 'asia', flag: '🇮🇳' },
  { code: 'hmn', name: 'Hmong', nativeName: 'Hmoob', region: 'asia', flag: '🇱🇦' },
  { code: 'hy', name: 'Armenian', nativeName: 'Հայերեն', region: 'asia', flag: '🇦🇲' },
  { code: 'ilo', name: 'Ilocano', nativeName: 'Ilokano', region: 'asia', flag: '🇵🇭' },
  { code: 'jw', name: 'Javanese', nativeName: 'Basa Jawa', region: 'asia', flag: '🇮🇩' },
  { code: 'kn', name: 'Kannada', nativeName: 'ಕನ್ನಡ', region: 'asia', flag: '🇮🇳' },
  { code: 'kk', name: 'Kazakh', nativeName: 'Қазақша', region: 'asia', flag: '🇰🇿' },
  { code: 'km', name: 'Khmer', nativeName: 'ខ្មែរ', region: 'asia', flag: '🇰🇭' },
  { code: 'gom', name: 'Konkani', nativeName: 'कोंकणी', region: 'asia', flag: '🇮🇳' },
  { code: 'ky', name: 'Kyrgyz', nativeName: 'Кыргызча', region: 'asia', flag: '🇰🇬' },
  { code: 'lo', name: 'Lao', nativeName: 'ລາວ', region: 'asia', flag: '🇱🇦' },
  { code: 'mai', name: 'Maithili', nativeName: 'मैथिली', region: 'asia', flag: '🇮🇳' },
  { code: 'ml', name: 'Malayalam', nativeName: 'മലയാളം', region: 'asia', flag: '🇮🇳' },
  { code: 'ms', name: 'Malay', nativeName: 'Bahasa Melayu', region: 'asia', flag: '🇲🇾' },
  { code: 'mr', name: 'Marathi', nativeName: 'मराठी', region: 'asia', flag: '🇮🇳' },
  { code: 'mni-Mtei', name: 'Meiteilon (Manipuri)', nativeName: 'ꯃꯩꯇꯩꯂꯣꯟ', region: 'asia', flag: '🇮🇳' },
  { code: 'lus', name: 'Mizo', nativeName: 'Mizo ṭawng', region: 'asia', flag: '🇮🇳' },
  { code: 'mn', name: 'Mongolian', nativeName: 'Монгол', region: 'asia', flag: '🇲🇳' },
  { code: 'my', name: 'Burmese (Myanmar)', nativeName: 'မြန်မာ', region: 'asia', flag: '🇲🇲' },
  { code: 'ne', name: 'Nepali', nativeName: 'नेपाली', region: 'asia', flag: '🇳🇵' },
  { code: 'or', name: 'Odia (Oriya)', nativeName: 'ଓଡ଼ିଆ', region: 'asia', flag: '🇮🇳' },
  { code: 'pa', name: 'Punjabi', nativeName: 'ਪੰਜਾਬੀ', region: 'asia', flag: '🇮🇳' },
  { code: 'sa', name: 'Sanskrit', nativeName: 'संस्कृतम्', region: 'asia', flag: '🇮🇳' },
  { code: 'sd', name: 'Sindhi', nativeName: 'سنڌي', region: 'asia', flag: '🇵🇰' },
  { code: 'si', name: 'Sinhala', nativeName: 'සිංහල', region: 'asia', flag: '🇱🇰' },
  { code: 'su', name: 'Sundanese', nativeName: 'Basa Sunda', region: 'asia', flag: '🇮🇩' },
  { code: 'tg', name: 'Tajik', nativeName: 'Тоҷикӣ', region: 'asia', flag: '🇹🇯' },
  { code: 'ta', name: 'Tamil', nativeName: 'தமிழ்', region: 'asia', flag: '🇮🇳' },
  { code: 'tt', name: 'Tatar', nativeName: 'Татар', region: 'asia', flag: '🇷🇺' },
  { code: 'te', name: 'Telugu', nativeName: 'తెలుగు', region: 'asia', flag: '🇮🇳' },
  { code: 'tk', name: 'Turkmen', nativeName: 'Türkmençe', region: 'asia', flag: '🇹🇲' },
  { code: 'ug', name: 'Uyghur', nativeName: 'ئۇيغۇرچە', region: 'asia', flag: '🇨🇳' },
  { code: 'uz', name: 'Uzbek', nativeName: 'Oʻzbekcha', region: 'asia', flag: '🇺🇿' },
  { code: 'war', name: 'Waray', nativeName: 'Winaray', region: 'asia', flag: '🇵🇭' },
  { code: 'hil', name: 'Hiligaynon', nativeName: 'Hiligaynon', region: 'asia', flag: '🇵🇭' },
  { code: 'pag', name: 'Pangasinan', nativeName: 'Pangasinan', region: 'asia', flag: '🇵🇭' },
  { code: 'bik', name: 'Bikol', nativeName: 'Bikol', region: 'asia', flag: '🇵🇭' },
  { code: 'ban', name: 'Balinese', nativeName: 'Basa Bali', region: 'asia', flag: '🇮🇩' },
  { code: 'min', name: 'Minangkabau', nativeName: 'Baso Minang', region: 'asia', flag: '🇮🇩' },
  { code: 'ace', name: 'Acehnese', nativeName: 'Basa Acèh', region: 'asia', flag: '🇮🇩' },
  { code: 'mad', name: 'Madurese', nativeName: 'Madhurâ', region: 'asia', flag: '🇮🇩' },
  { code: 'bjn', name: 'Banjar', nativeName: 'Bahasa Banjar', region: 'asia', flag: '🇮🇩' },
  { code: 'bug', name: 'Buginese', nativeName: 'Basa Ugi', region: 'asia', flag: '🇮🇩' },
  { code: 'pam', name: 'Kapampangan', nativeName: 'Kapampangan', region: 'asia', flag: '🇵🇭' },
  { code: 'ba', name: 'Bashkir', nativeName: 'Башҡортса', region: 'asia', flag: '🇷🇺' },
  { code: 'cv', name: 'Chuvash', nativeName: 'Чӑвашла', region: 'asia', flag: '🇷🇺' },
  { code: 'sah', name: 'Sakha (Yakut)', nativeName: 'Саха тыла', region: 'asia', flag: '🇷🇺' },
  { code: 'tyv', name: 'Tuvan', nativeName: 'Тыва дыл', region: 'asia', flag: '🇷🇺' },
  { code: 'bxr', name: 'Buryat', nativeName: 'Буряад хэлэн', region: 'asia', flag: '🇷🇺' },
  { code: 'che', name: 'Chechen', nativeName: 'Нохчийн мотт', region: 'asia', flag: '🇷🇺' },
  { code: 'av', name: 'Avar', nativeName: 'Авар мацӀ', region: 'asia', flag: '🇷🇺' },

  // --- Africa ---
  { code: 'af', name: 'Afrikaans', nativeName: 'Afrikaans', region: 'africa', flag: '🇿🇦' },
  { code: 'ak', name: 'Akan / Twi', nativeName: 'Asante Twi', region: 'africa', flag: '🇬🇭' },
  { code: 'am', name: 'Amharic', nativeName: 'አማርኛ', region: 'africa', flag: '🇪🇹' },
  { code: 'bm', name: 'Bambara', nativeName: 'Bamanankan', region: 'africa', flag: '🇲🇱' },
  { code: 'ee', name: 'Ewe', nativeName: 'Eʋegbe', region: 'africa', flag: '🇬🇭' },
  { code: 'kri', name: 'Krio', nativeName: 'Krio', region: 'africa', flag: '🇸🇱' },
  { code: 'ln', name: 'Lingala', nativeName: 'Lingála', region: 'africa', flag: '🇨🇩' },
  { code: 'lg', name: 'Luganda', nativeName: 'Oluganda', region: 'africa', flag: '🇺🇬' },
  { code: 'mg', name: 'Malagasy', nativeName: 'Malagasy', region: 'africa', flag: '🇲🇬' },
  { code: 'nso', name: 'Northern Sotho (Sepedi)', nativeName: 'Sepedi', region: 'africa', flag: '🇿🇦' },
  { code: 'ny', name: 'Chichewa (Nyanja)', nativeName: 'Chinyanja', region: 'africa', flag: '🇲🇼' },
  { code: 'om', name: 'Oromo', nativeName: 'Afaan Oromoo', region: 'africa', flag: '🇪🇹' },
  { code: 'rw', name: 'Kinyarwanda', nativeName: 'Ikinyarwanda', region: 'africa', flag: '🇷🇼' },
  { code: 'sn', name: 'Shona', nativeName: 'chiShona', region: 'africa', flag: '🇿🇼' },
  { code: 'so', name: 'Somali', nativeName: 'Soomaali', region: 'africa', flag: '🇸🇴' },
  { code: 'st', name: 'Sesotho', nativeName: 'Sesotho', region: 'africa', flag: '🇿🇦' },
  { code: 'ti', name: 'Tigrinya', nativeName: 'ትግርኛ', region: 'africa', flag: '🇪🇷' },
  { code: 'ts', name: 'Tsonga', nativeName: 'Xitsonga', region: 'africa', flag: '🇿🇦' },
  { code: 'tn', name: 'Tswana', nativeName: 'Setswana', region: 'africa', flag: '🇧🇼' },
  { code: 'wo', name: 'Wolof', nativeName: 'Wolof', region: 'africa', flag: '🇸🇳' },
  { code: 'xh', name: 'Xhosa', nativeName: 'isiXhosa', region: 'africa', flag: '🇿🇦' },
  { code: 'zu', name: 'Zulu', nativeName: 'isiZulu', region: 'africa', flag: '🇿🇦' },
  { code: 'ff', name: 'Fulani / Fula', nativeName: 'Fulfulde', region: 'africa', flag: '🇳🇬' },
  { code: 'kg', name: 'Kongo', nativeName: 'Kikongo', region: 'africa', flag: '🇨🇬' },
  { code: 'rn', name: 'Rundi (Kirundi)', nativeName: 'Ikirundi', region: 'africa', flag: '🇧🇮' },
  { code: 'ss', name: 'Swati', nativeName: 'SiSwati', region: 'africa', flag: '🇸🇿' },
  { code: 've', name: 'Venda', nativeName: 'Tshivenḓa', region: 'africa', flag: '🇿🇦' },
  { code: 'nr', name: 'Southern Ndebele', nativeName: 'isiNdebele', region: 'africa', flag: '🇿🇦' },
  { code: 'fon', name: 'Fon', nativeName: 'Fon gbè', region: 'africa', flag: '🇧🇯' },
  { code: 'bci', name: 'Baoulé', nativeName: 'Baoulé', region: 'africa', flag: '🇨🇮' },
  { code: 'din', name: 'Dinka', nativeName: 'Thuɔŋjäŋ', region: 'africa', flag: '🇸🇸' },
  { code: 'ach', name: 'Acholi', nativeName: 'Acoli', region: 'africa', flag: '🇺🇬' },
  { code: 'luo', name: 'Luo', nativeName: 'Dholuo', region: 'africa', flag: '🇰🇪' },
  { code: 'mfe', name: 'Mauritian Creole', nativeName: 'Morisien', region: 'africa', flag: '🇲🇺' },
  { code: 'tiv', name: 'Tiv', nativeName: 'Tiv', region: 'africa', flag: '🇳🇬' },
  { code: 'ibb', name: 'Ibibio', nativeName: 'Ibibio', region: 'africa', flag: '🇳🇬' },
  { code: 'edo', name: 'Edo', nativeName: 'Ẹ̀dó', region: 'africa', flag: '🇳🇬' },
  { code: 'urh', name: 'Urhobo', nativeName: 'Urhobo', region: 'africa', flag: '🇳🇬' },
  { code: 'son', name: 'Songhai', nativeName: 'Soŋay', region: 'africa', flag: '🇲🇱' },

  // --- Middle East ---
  { code: 'he', name: 'Hebrew', nativeName: 'עברית', region: 'middle_east', flag: '🇮🇱' },
  { code: 'ku', name: 'Kurdish (Kurmanji)', nativeName: 'Kurdî (Kurmancî)', region: 'middle_east', flag: '🇹🇷' },
  { code: 'ckb', name: 'Kurdish (Sorani)', nativeName: 'سۆرانی', region: 'middle_east', flag: '🇮🇶' },
  { code: 'ps', name: 'Pashto', nativeName: 'پښتو', region: 'middle_east', flag: '🇦🇫' },
  { code: 'syr', name: 'Syriac', nativeName: 'ܣܘܪܝܝܐ', region: 'middle_east', flag: '🇸🇾' },

  // --- Americas & Indigenous ---
  { code: 'ay', name: 'Aymara', nativeName: 'Aymar aru', region: 'americas', flag: '🇧🇴' },
  { code: 'gn', name: 'Guarani', nativeName: 'Avañeʼẽ', region: 'americas', flag: '🇵🇾' },
  { code: 'ht', name: 'Haitian Creole', nativeName: 'Kreyòl Ayisyen', region: 'americas', flag: '🇭🇹' },
  { code: 'qu', name: 'Quechua', nativeName: 'Runasimi', region: 'americas', flag: '🇵🇪' },
  { code: 'pap', name: 'Papiamento', nativeName: 'Papiamentu', region: 'americas', flag: '🇦🇼' },
  { code: 'chr', name: 'Cherokee', nativeName: 'ᏣᎳᎩ', region: 'americas', flag: '🇺🇸' },
  { code: 'iu', name: 'Inuktitut', nativeName: 'ᐃᓄᒃᑎᑐᑦ', region: 'americas', flag: '🇨🇦' },
  { code: 'kl', name: 'Greenlandic', nativeName: 'Kalaallisut', region: 'americas', flag: '🇬🇱' },
  { code: 'nah', name: 'Nahuatl', nativeName: 'Nāhuatl', region: 'americas', flag: '🇲🇽' },

  // --- Oceania ---
  { code: 'haw', name: 'Hawaiian', nativeName: 'ʻŌlelo Hawaiʻi', region: 'oceania', flag: '🌺' },
  { code: 'mi', name: 'Maori', nativeName: 'Te Reo Māori', region: 'oceania', flag: '🇳🇿' },
  { code: 'sm', name: 'Samoan', nativeName: 'Gagana Samoa', region: 'oceania', flag: '🇼🇸' },
  { code: 'to', name: 'Tongan', nativeName: 'Lea Faka-Tonga', region: 'oceania', flag: '🇹🇴' },
  { code: 'fj', name: 'Fijian', nativeName: 'Na Vosa Vakaviti', region: 'oceania', flag: '🇫🇯' }
];

export const POPULAR_LANGUAGES = SUPPORTED_LANGUAGES.filter(lang => lang.isPopular);

export function getLanguageByCode(code: string): SupportedLanguage | undefined {
  const normalized = (code || '').toLowerCase().trim();
  return SUPPORTED_LANGUAGES.find(
    lang => lang.code.toLowerCase() === normalized || lang.code.toLowerCase().startsWith(`${normalized}-`)
  );
}

export function searchLanguages(query: string, region?: string): SupportedLanguage[] {
  const cleanQuery = query.toLowerCase().trim();
  return SUPPORTED_LANGUAGES.filter(lang => {
    const matchesRegion = !region || region === 'all' || (region === 'popular' ? lang.isPopular : lang.region === region);
    if (!matchesRegion) return false;
    if (!cleanQuery) return true;

    return (
      lang.name.toLowerCase().includes(cleanQuery) ||
      lang.nativeName.toLowerCase().includes(cleanQuery) ||
      lang.code.toLowerCase().includes(cleanQuery)
    );
  });
}
