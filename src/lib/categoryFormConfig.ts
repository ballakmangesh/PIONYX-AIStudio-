import type { IntroLanguage, ListingType } from '../types/pionyx';

export interface CategoryFormCopy {
  titleLabel: string;
  titlePlaceholder: string;
  quantityLabel: string;
  detailsLabel: string;
  detailsPlaceholder: string;
  specsLabel: string;
  specsPlaceholder: string;
  priceLabel: string;
  priceHint: string;
  locationPlaceholder: string;
}

interface BilingualSideConfig {
  en: CategoryFormCopy;
  hi: CategoryFormCopy;
}

export interface CategoryFormPreset {
  defaultUnit: string;
  suggestedUnits: string[];
  need: BilingualSideConfig;
  offer: BilingualSideConfig;
}

const DEFAULT_PRESET: CategoryFormPreset = {
  defaultUnit: 'units',
  suggestedUnits: ['units', 'jobs', 'kg', 'hours', 'sets'],
  need: {
    en: {
      titleLabel: 'What do you need?',
      titlePlaceholder: 'e.g., Need solar inverter installation or 50 kg organic wheat',
      quantityLabel: 'Quantity Needed',
      detailsLabel: 'Describe your requirement',
      detailsPlaceholder: 'Mention what you need, preferred quality, delivery expectations, or work scope…',
      specsLabel: 'Key specifications (optional)',
      specsPlaceholder: 'Size, brand, grade, or special requirement',
      priceLabel: 'Your Pi (π) Budget',
      priceHint: 'Enter your own budget in Pi (π). Buyers pay 0% platform fee.',
      locationPlaceholder: 'City, Area, State / Country (e.g., Pune, Maharashtra)',
    },
    hi: {
      titleLabel: 'आपको क्या चाहिए?',
      titlePlaceholder: 'उदा., 2BHK के लिए इलेक्ट्रीशियन या 50 किलो बासमती चावल चाहिए',
      quantityLabel: 'कितनी मात्रा चाहिए?',
      detailsLabel: 'अपनी आवश्यकता का विवरण लिखें',
      detailsPlaceholder: 'आपको क्या चाहिए, गुणवत्ता, समयसीमा या कार्य का विवरण लिखें…',
      specsLabel: 'मुख्य विवरण / मानक (वैकल्पिक)',
      specsPlaceholder: 'साइज़, ब्रांड, ग्रेड या विशेष शर्तें',
      priceLabel: 'आपका Pi (π) बजट',
      priceHint: 'अपना Pi (π) बजट स्वयं दर्ज करें। खरीदार से 0% शुल्क लिया जाता है।',
      locationPlaceholder: 'शहर, क्षेत्र, राज्य / देश (उदा., पुणे, महाराष्ट्र)',
    },
  },
  offer: {
    en: {
      titleLabel: 'What do you provide?',
      titlePlaceholder: 'e.g., Certified Electrician Service or Fresh Farm Produce Supply',
      quantityLabel: 'Available Quantity / Capacity',
      detailsLabel: 'Describe your product or service',
      detailsPlaceholder: 'Share what is included, your experience, quality standards, and delivery terms…',
      specsLabel: 'Specifications / Warranty (optional)',
      specsPlaceholder: 'Grade, model, warranty, tools included, or capacity',
      priceLabel: 'Your Pi (π) Price',
      priceHint: 'Set your own Pi (π) price. 2% seller fee applies only on confirmed completed orders.',
      locationPlaceholder: 'Service Area / Dispatch City (e.g., Mumbai, Maharashtra)',
    },
    hi: {
      titleLabel: 'आप क्या सेवा या उत्पाद प्रदान करते हैं?',
      titlePlaceholder: 'उदा., अनुभवी इलेक्ट्रीशियन सेवा या ताज़ा कृषि उत्पाद सप्लाई',
      quantityLabel: 'उपलब्ध मात्रा / क्षमता',
      detailsLabel: 'अपने उत्पाद या सेवा का विवरण लिखें',
      detailsPlaceholder: 'क्या शामिल है, आपका अनुभव, गुणवत्ता और डिलीवरी की जानकारी लिखें…',
      specsLabel: 'विशेषताएँ / वारंटी (वैकल्पिक)',
      specsPlaceholder: 'ग्रेड, मॉडल, वारंटी या उपलब्ध उपकरण',
      priceLabel: 'आपकी Pi (π) कीमत',
      priceHint: 'अपनी Pi (π) कीमत स्वयं तय करें। 2% विक्रेता शुल्क केवल पूर्ण पुष्टि ऑर्डर पर लगता है।',
      locationPlaceholder: 'सेवा क्षेत्र / शहर (उदा., मुंबई, महाराष्ट्र)',
    },
  },
};

const CATEGORY_PRESETS: Record<string, CategoryFormPreset> = {
  'Home Services & Daily Repairs': {
    defaultUnit: 'visits',
    suggestedUnits: ['visits', 'jobs', 'hours', 'days', 'units'],
    need: {
      en: {
        titleLabel: 'Which home repair or service do you need?',
        titlePlaceholder: 'e.g., Need electrician for inverter wiring & ceiling fan install',
        quantityLabel: 'Number of visits / rooms / appliances',
        detailsLabel: 'Describe the repair or household work',
        detailsPlaceholder: 'Explain the issue, room count, or appliance model so technicians can quote accurately…',
        specsLabel: 'Appliance / Work Specs (optional)',
        specsPlaceholder: 'e.g., 1.5 Ton Split AC, 2BHK full wiring, bathroom pipe leak',
        priceLabel: 'Your Pi (π) Budget for this service',
        priceHint: 'Enter your budget per visit/job in Pi (π). Buyers pay 0% fee.',
        locationPlaceholder: 'Area & City (e.g., Wakad, Pune)',
      },
      hi: {
        titleLabel: 'आपको कौन-सी घरेलू मरम्मत या सेवा चाहिए?',
        titlePlaceholder: 'उदा., इन्वर्टर वायरिंग और पंखा लगाने के लिए इलेक्ट्रीशियन चाहिए',
        quantityLabel: 'कितनी विज़िट / कमरे / उपकरण?',
        detailsLabel: 'काम या समस्या का विवरण लिखें',
        detailsPlaceholder: 'समस्या, कमरों की संख्या या उपकरण की जानकारी लिखें ताकि सही कारीगर जुड़ सके…',
        specsLabel: 'उपकरण / कार्य विवरण (वैकल्पिक)',
        specsPlaceholder: 'उदा., 1.5 टन AC सर्विस, बाथरूम पाइप लीकेज, पेंटिंग',
        priceLabel: 'इस सेवा के लिए आपका Pi (π) बजट',
        priceHint: 'प्रति विज़िट या काम का अपना Pi (π) बजट दर्ज करें। खरीदार शुल्क 0%।',
        locationPlaceholder: 'इलाका और शहर (उदा., वाकड़, पुणे)',
      },
    },
    offer: {
      en: {
        titleLabel: 'Which home service or repair do you provide?',
        titlePlaceholder: 'e.g., Licensed Electrician — Inverter, Wiring & Appliance Repair',
        quantityLabel: 'Available slots / jobs per week',
        detailsLabel: 'Describe your service & experience',
        detailsPlaceholder: 'Mention years of experience, tools carried, same-day availability, and work guarantee…',
        specsLabel: 'Tools / Certification / Warranty (optional)',
        specsPlaceholder: 'e.g., 8+ yrs experience, 30-day service warranty, own toolkit',
        priceLabel: 'Your Service Rate in Pi (π)',
        priceHint: 'Set your rate per visit/job in Pi (π). You can also add Labour + Material quote.',
        locationPlaceholder: 'Areas you cover (e.g., Pune & PCMC)',
      },
      hi: {
        titleLabel: 'आप कौन-सी घरेलू सेवा या मरम्मत करते हैं?',
        titlePlaceholder: 'उदा., अनुभवी इलेक्ट्रीशियन — वायरिंग, इन्वर्टर और AC रिपेयर',
        quantityLabel: 'उपलब्ध स्लॉट / कार्य क्षमता',
        detailsLabel: 'अपनी सेवा और अनुभव लिखें',
        detailsPlaceholder: 'अपना अनुभव, उपलब्ध औज़ार, और काम की गारंटी के बारे में बताएँ…',
        specsLabel: 'अनुभव / वारंटी (वैकल्पिक)',
        specsPlaceholder: 'उदा., 8 वर्ष अनुभव, 30 दिन सर्विस वारंटी',
        priceLabel: 'आपकी सेवा दर Pi (π) में',
        priceHint: 'अपनी Pi (π) दर स्वयं तय करें। लेबर + मटेरियल कोटेशन भी जोड़ सकते हैं।',
        locationPlaceholder: 'आप किन क्षेत्रों में सेवा देते हैं (उदा., पुणे और PCMC)',
      },
    },
  },
  'Construction & Civil Work': {
    defaultUnit: 'sq.ft',
    suggestedUnits: ['sq.ft', 'jobs', 'tons', 'days', 'workers'],
    need: {
      en: {
        titleLabel: 'What construction or civil work do you need?',
        titlePlaceholder: 'e.g., Complete 2BHK house construction or terrace waterproofing',
        quantityLabel: 'Area / Project Size',
        detailsLabel: 'Project scope & construction details',
        detailsPlaceholder: 'Share plot size, floors, material preference (turnkey or labour-only), and target start date…',
        specsLabel: 'Structural / Material Specs (optional)',
        specsPlaceholder: 'e.g., RCC frame, Fe550D TMT steel, branded cement, turnkey finish',
        priceLabel: 'Your Pi (π) Budget',
        priceHint: 'Enter your target Pi (π) budget per sq.ft or for the full project.',
        locationPlaceholder: 'Site Location (e.g., Nashik, Maharashtra)',
      },
      hi: {
        titleLabel: 'आपको कौन-सा निर्माण या सिविल कार्य करवाना है?',
        titlePlaceholder: 'उदा., 1200 sq.ft 2BHK मकान निर्माण या छत वॉटरप्रूफिंग',
        quantityLabel: 'क्षेत्रफल / प्रोजेक्ट मात्रा',
        detailsLabel: 'निर्माण कार्य का पूरा विवरण लिखें',
        detailsPlaceholder: 'प्लॉट साइज़, मंज़िलें, मटेरियल सहित या केवल लेबर, और समयसीमा लिखें…',
        specsLabel: 'मटेरियल / तकनीकी विवरण (वैकल्पिक)',
        specsPlaceholder: 'उदा., RCC ढांचा, TMT स्टील, टर्नकी फिनिशिंग',
        priceLabel: 'आपका Pi (π) बजट',
        priceHint: 'प्रति sq.ft या पूरे प्रोजेक्ट का अपना Pi (π) बजट दर्ज करें।',
        locationPlaceholder: 'साइट का स्थान (उदा., नासिक, महाराष्ट्र)',
      },
    },
    offer: {
      en: {
        titleLabel: 'What construction service or material do you offer?',
        titlePlaceholder: 'e.g., Turnkey House Construction Contractor — Material + Labour',
        quantityLabel: 'Capacity / Project Area',
        detailsLabel: 'Describe your construction offering',
        detailsPlaceholder: 'List past projects, engineering supervision, material grades, and milestone schedule…',
        specsLabel: 'Quality Standards / Inclusions (optional)',
        specsPlaceholder: 'e.g., Architectural drawings included, 5-year waterproofing warranty',
        priceLabel: 'Your Pi (π) Rate / Quote',
        priceHint: 'Set your Pi (π) rate per sq.ft or job. Optional Labour + Material split available.',
        locationPlaceholder: 'Operating Region (e.g., Pune, Mumbai, Thane)',
      },
      hi: {
        titleLabel: 'आप कौन-सी निर्माण सेवा या सामग्री प्रदान करते हैं?',
        titlePlaceholder: 'उदा., टर्नकी मकान निर्माण ठेकेदार — मटेरियल और लेबर सहित',
        quantityLabel: 'कार्य क्षमता / क्षेत्रफल',
        detailsLabel: 'अपनी निर्माण सेवा का विवरण लिखें',
        detailsPlaceholder: 'पूर्व प्रोजेक्ट, इंजीनियरिंग देखरेख, मटेरियल गुणवत्ता और समयसीमा लिखें…',
        specsLabel: 'गुणवत्ता मानक / शामिल सुविधाएँ (वैकल्पिक)',
        specsPlaceholder: 'उदा., नक्शा शामिल, 5 साल वॉटरप्रूफिंग वारंटी',
        priceLabel: 'आपकी Pi (π) दर / कोटेशन',
        priceHint: 'प्रति sq.ft या काम की Pi (π) दर दर्ज करें। लेबर + मटेरियल विभाजन विकल्प उपलब्ध।',
        locationPlaceholder: 'कार्य क्षेत्र (उदा., पुणे, मुंबई, ठाणे)',
      },
    },
  },
  'Agriculture & Farming': {
    defaultUnit: 'quintals',
    suggestedUnits: ['quintals', 'kg', 'tons', 'acres', 'liters'],
    need: {
      en: {
        titleLabel: 'What crop, produce, or farm input do you need?',
        titlePlaceholder: 'e.g., Need 20 quintals Grade-A Basmati rice or drip irrigation kit',
        quantityLabel: 'Required Quantity',
        detailsLabel: 'Crop variety, quality & delivery details',
        detailsPlaceholder: 'Specify variety, freshness/moisture grade, packaging, and pickup or delivery preference…',
        specsLabel: 'Variety / Organic Grade (optional)',
        specsPlaceholder: 'e.g., 1121 Steam Basmati, moisture <12%, 50kg PP bags',
        priceLabel: 'Your Pi (π) Budget',
        priceHint: 'Enter your Pi (π) budget per quintal/kg directly.',
        locationPlaceholder: 'Mandi / Village / City (e.g., Indore, MP)',
      },
      hi: {
        titleLabel: 'आपको कौन-सी फसल, अनाज या खेती सामग्री चाहिए?',
        titlePlaceholder: 'उदा., 20 क्विंटल ग्रेड-A बासमती चावल या ड्रिप सिंचाई किट चाहिए',
        quantityLabel: 'आवश्यक मात्रा',
        detailsLabel: 'फसल की किस्म, गुणवत्ता और डिलीवरी विवरण',
        detailsPlaceholder: 'किस्म, ताज़गी, पैकिंग और पिकअप या डिलीवरी की जानकारी लिखें…',
        specsLabel: 'किस्म / ऑर्गेनिक ग्रेड (वैकल्पिक)',
        specsPlaceholder: 'उदा., 1121 बासमती, 50 किलो बोरी पैकिंग',
        priceLabel: 'आपका Pi (π) बजट',
        priceHint: 'प्रति क्विंटल या किलो अपना Pi (π) बजट दर्ज करें।',
        locationPlaceholder: 'मंडी / गाँव / शहर (उदा., इंदौर, मध्य प्रदेश)',
      },
    },
    offer: {
      en: {
        titleLabel: 'What farm produce or agriculture supply do you offer?',
        titlePlaceholder: 'e.g., Direct-from-Farm Organic Turmeric & Fresh Vegetables',
        quantityLabel: 'Available Stock',
        detailsLabel: 'Harvest details, quality & dispatch',
        detailsPlaceholder: 'Share harvest date, farming method (organic/natural), packaging, and minimum order…',
        specsLabel: 'Grade / Packing / Harvest Date (optional)',
        specsPlaceholder: 'e.g., Freshly harvested, sorted Grade-A, farm-gate pickup or transport',
        priceLabel: 'Your Farm Price in Pi (π)',
        priceHint: 'Set your own Pi (π) selling price directly without middlemen.',
        locationPlaceholder: 'Farm / Mandi Location (e.g., Sangli, Maharashtra)',
      },
      hi: {
        titleLabel: 'आप कौन-सा कृषि उत्पाद या सामग्री बेचते हैं?',
        titlePlaceholder: 'उदा., सीधे खेत से ताज़ी ऑर्गेनिक हल्दी और सब्ज़ियाँ',
        quantityLabel: 'उपलब्ध स्टॉक',
        detailsLabel: 'फसल की जानकारी, गुणवत्ता और डिलीवरी',
        detailsPlaceholder: 'कटाई की तारीख, खेती का तरीका, पैकिंग और न्यूनतम ऑर्डर की जानकारी लिखें…',
        specsLabel: 'ग्रेड / पैकिंग (वैकल्पिक)',
        specsPlaceholder: 'उदा., ताज़ी छँटी हुई ग्रेड-A फसल, ट्रांसपोर्ट उपलब्ध',
        priceLabel: 'आपकी फसल कीमत Pi (π) में',
        priceHint: 'बिना बिचौलियों के अपनी Pi (π) कीमत स्वयं तय करें।',
        locationPlaceholder: 'खेत / मंडी स्थान (उदा., सांगली, महाराष्ट्र)',
      },
    },
  },
  'Fabrication & Machining': {
    defaultUnit: 'units',
    suggestedUnits: ['units', 'kg', 'tons', 'jobs', 'hours'],
    need: {
      en: {
        titleLabel: 'What fabrication, welding, or CNC job do you need?',
        titlePlaceholder: 'e.g., Need SS 304 tank welding & CNC flange machining',
        quantityLabel: 'Number of pieces / weight / jobs',
        detailsLabel: 'Drawing specs, material & tolerances',
        detailsPlaceholder: 'Specify MS/SS/Aluminium grade, thickness, welding type (TIG/MIG), and delivery timeline…',
        specsLabel: 'Grade & Tolerance Specs (optional)',
        specsPlaceholder: 'e.g., SS 304, 3mm sheet, ±0.05mm CNC tolerance',
        priceLabel: 'Your Pi (π) Budget',
        priceHint: 'Enter your target Pi (π) budget per piece or per kg.',
        locationPlaceholder: 'Industrial Area / City (e.g., Bhosari MIDC, Pune)',
      },
      hi: {
        titleLabel: 'आपको कौन-सा फैब्रिकेशन, वेल्डिंग या CNC काम करवाना है?',
        titlePlaceholder: 'उदा., SS 304 टैंक वेल्डिंग या CNC लेज़र कटिंग काम चाहिए',
        quantityLabel: 'पीस / वज़न / जॉब मात्रा',
        detailsLabel: 'ड्राइंग, मटेरियल और टॉलरेंस विवरण',
        detailsPlaceholder: 'MS/SS/एल्युमिनियम ग्रेड, मोटाई, TIG/MIG वेल्डिंग और समयसीमा लिखें…',
        specsLabel: 'ग्रेड और तकनीकी मानक (वैकल्पिक)',
        specsPlaceholder: 'उदा., SS 304, 3mm शीट, ±0.05mm टॉलरेंस',
        priceLabel: 'आपका Pi (π) बजट',
        priceHint: 'प्रति पीस या प्रति किलो अपना Pi (π) बजट दर्ज करें।',
        locationPlaceholder: 'औद्योगिक क्षेत्र / शहर (उदा., भोसरी MIDC, पुणे)',
      },
    },
    offer: {
      en: {
        titleLabel: 'What fabrication, welding, or CNC service do you offer?',
        titlePlaceholder: 'e.g., Precision CNC Turning, VMC Milling & TIG/MIG Welding Workshop',
        quantityLabel: 'Production Capacity / Lots',
        detailsLabel: 'Workshop machines & capabilities',
        detailsPlaceholder: 'Mention machines available (CNC, VMC, Fiber Laser), materials handled, and lead time…',
        specsLabel: 'Machine Specs & ISO / QA (optional)',
        specsPlaceholder: 'e.g., 3kW Fiber Laser, 4-Axis VMC, SS/MS/Aluminium job work',
        priceLabel: 'Your Job-Work Price in Pi (π)',
        priceHint: 'Enter your Pi (π) rate. Use optional Labour + Material breakdown for detailed quotes.',
        locationPlaceholder: 'Workshop Location (e.g., Peenya, Bengaluru)',
      },
      hi: {
        titleLabel: 'आप कौन-सी फैब्रिकेशन, वेल्डिंग या CNC सेवा देते हैं?',
        titlePlaceholder: 'उदा., CNC टर्निंग, VMC मिलिंग और SS/MS वेल्डिंग वर्कशॉप',
        quantityLabel: 'उत्पादन क्षमता / लॉट',
        detailsLabel: 'वर्कशॉप मशीनें और क्षमता का विवरण',
        detailsPlaceholder: 'उपलब्ध मशीनें (CNC, VMC, लेज़र कटिंग), मटेरियल और डिलीवरी समय लिखें…',
        specsLabel: 'मशीन क्षमता / गुणवत्ता (वैकल्पिक)',
        specsPlaceholder: 'उदा., 3kW फाइबर लेज़र, SS/MS/एल्युमिनियम जॉब-वर्क',
        priceLabel: 'आपकी जॉब-वर्क कीमत Pi (π) में',
        priceHint: 'अपनी Pi (π) दर दर्ज करें। लेबर + मटेरियल कोटेशन विकल्प भी उपलब्ध है।',
        locationPlaceholder: 'वर्कशॉप स्थान (उदा., पीन्या, बेंगलुरु)',
      },
    },
  },
  'Jobs, Manpower & Workers': {
    defaultUnit: 'workers',
    suggestedUnits: ['workers', 'days', 'months', 'hours', 'jobs'],
    need: {
      en: {
        titleLabel: 'Which skilled worker, technician, or staff do you need?',
        titlePlaceholder: 'e.g., Hiring 4 certified TIG welders & 2 site helpers',
        quantityLabel: 'Number of workers / duration',
        detailsLabel: 'Role responsibilities, shift & requirements',
        detailsPlaceholder: 'Mention skills required, daily/monthly shift hours, accommodation, and joining date…',
        specsLabel: 'Experience / Certification (optional)',
        specsPlaceholder: 'e.g., ITI / 2+ yrs industrial welding experience',
        priceLabel: 'Your Pi (π) Wage / Budget',
        priceHint: 'Enter your Pi (π) pay budget per worker/day or per month.',
        locationPlaceholder: 'Work Location (e.g., Surat, Gujarat)',
      },
      hi: {
        titleLabel: 'आपको कौन-से कारीगर, तकनीशियन या कर्मचारी चाहिए?',
        titlePlaceholder: 'उदा., 4 अनुभवी वेल्डर और 2 साइट हेल्पर चाहिए',
        quantityLabel: 'कितने कामगार / अवधि?',
        detailsLabel: 'काम की ज़िम्मेदारी, शिफ्ट और शर्तें लिखें',
        detailsPlaceholder: 'ज़रूरी हुनर, शिफ्ट समय, रहने की सुविधा और जॉइनिंग तारीख लिखें…',
        specsLabel: 'अनुभव / प्रमाणपत्र (वैकल्पिक)',
        specsPlaceholder: 'उदा., ITI या 2 वर्ष का कार्य अनुभव',
        priceLabel: 'आपका Pi (π) वेतन / बजट',
        priceHint: 'प्रति कामगार या प्रतिदिन/माह का अपना Pi (π) बजट लिखें।',
        locationPlaceholder: 'कार्य स्थान (उदा., सूरत, गुजरात)',
      },
    },
    offer: {
      en: {
        titleLabel: 'What job role or skilled manpower do you offer?',
        titlePlaceholder: 'e.g., Certified CNC Operator & Fitter Seeking Immediate Work',
        quantityLabel: 'Available workers / days',
        detailsLabel: 'Skills, experience & availability',
        detailsPlaceholder: 'Highlight your trade skills, years of experience, preferred shift, and willingness to relocate…',
        specsLabel: 'Certifications / Trade Skills (optional)',
        specsPlaceholder: 'e.g., 5 yrs CNC Fanuc control, blueprint reading, safety certified',
        priceLabel: 'Your Expected Rate in Pi (π)',
        priceHint: 'Enter your expected Pi (π) compensation per day, month, or job.',
        locationPlaceholder: 'Current City / Preferred Locations',
      },
      hi: {
        titleLabel: 'आप कौन-सा काम या कुशल मानवशक्ति प्रदान करते हैं?',
        titlePlaceholder: 'उदा., अनुभवी CNC ऑपरेटर और फिटर — तुरंत कार्य के लिए उपलब्ध',
        quantityLabel: 'उपलब्ध कामगार / दिन',
        detailsLabel: 'अपना हुनर, अनुभव और उपलब्धता लिखें',
        detailsPlaceholder: 'अपना कार्य अनुभव, ट्रेड स्किल्स और उपलब्ध तारीख लिखें…',
        specsLabel: 'प्रमाणपत्र / विशेष कौशल (वैकल्पिक)',
        specsPlaceholder: 'उदा., 5 वर्ष CNC अनुभव, ड्राइंग रीडिंग',
        priceLabel: 'आपकी अपेक्षित दर Pi (π) में',
        priceHint: 'प्रतिदिन, प्रतिमाह या प्रति कार्य अपनी Pi (π) दर लिखें।',
        locationPlaceholder: 'वर्तमान शहर / कार्य क्षेत्र',
      },
    },
  },
  'Vehicles & Automotive': {
    defaultUnit: 'units',
    suggestedUnits: ['units', 'days', 'jobs', 'hours', 'visits'],
    need: {
      en: {
        titleLabel: 'What vehicle, spare part, or mechanic service do you need?',
        titlePlaceholder: 'e.g., Need pickup truck rental or diesel engine mechanic',
        quantityLabel: 'Quantity / Days / Vehicles',
        detailsLabel: 'Vehicle model, route, or repair details',
        detailsPlaceholder: 'Share vehicle type, make/model, trip distance, or part requirement…',
        specsLabel: 'Model / Part Number (optional)',
        specsPlaceholder: 'e.g., 1.5 ton loader, BS6 diesel service, OEM brake pads',
        priceLabel: 'Your Pi (π) Budget',
        priceHint: 'Enter your Pi (π) budget for the vehicle, rental, or repair.',
        locationPlaceholder: 'City / Route (e.g., Nagpur, Maharashtra)',
      },
      hi: {
        titleLabel: 'आपको कौन-सा वाहन, स्पेयर पार्ट या मैकेनिक सेवा चाहिए?',
        titlePlaceholder: 'उदा., पिकअप ट्रक किराए पर या ट्रैक्टर मैकेनिक चाहिए',
        quantityLabel: 'मात्रा / दिन / वाहन संख्या',
        detailsLabel: 'वाहन मॉडल, रूट या मरम्मत विवरण',
        detailsPlaceholder: 'वाहन का प्रकार, मॉडल, दूरी या पार्ट की जानकारी लिखें…',
        specsLabel: 'मॉडल / पार्ट नंबर (वैकल्पिक)',
        specsPlaceholder: 'उदा., 1.5 टन लोडर, ओरिजिनल पार्ट्स',
        priceLabel: 'आपका Pi (π) बजट',
        priceHint: 'वाहन, किराए या मरम्मत के लिए अपना Pi (π) बजट लिखें।',
        locationPlaceholder: 'शहर / रूट (उदा., नागपुर, महाराष्ट्र)',
      },
    },
    offer: {
      en: {
        titleLabel: 'What vehicle, parts, or automotive service do you provide?',
        titlePlaceholder: 'e.g., Commercial Pickup Truck on Rent or Multi-Brand Car Workshop',
        quantityLabel: 'Available Units / Days',
        detailsLabel: 'Describe your vehicle or service',
        detailsPlaceholder: 'Mention condition, driver availability, warranty on parts, or service coverage…',
        specsLabel: 'Vehicle / Service Specs (optional)',
        specsPlaceholder: 'e.g., Insured vehicle with driver, doorstep mechanic available',
        priceLabel: 'Your Price in Pi (π)',
        priceHint: 'Enter your Pi (π) rate per day, job, or unit.',
        locationPlaceholder: 'Service City / Highway Corridor',
      },
      hi: {
        titleLabel: 'आप कौन-सा वाहन, पार्ट्स या ऑटो सेवा प्रदान करते हैं?',
        titlePlaceholder: 'उदा., किराए के लिए पिकअप ट्रक या कार/बाइक सर्विस वर्कशॉप',
        quantityLabel: 'उपलब्ध वाहन / दिन',
        detailsLabel: 'अपने वाहन या सेवा का विवरण लिखें',
        detailsPlaceholder: 'वाहन की स्थिति, ड्राइवर सुविधा, वारंटी और सेवा क्षेत्र लिखें…',
        specsLabel: 'वाहन / सेवा विवरण (वैकल्पिक)',
        specsPlaceholder: 'उदा., ड्राइवर सहित, डोरस्टेप मैकेनिक सुविधा',
        priceLabel: 'आपकी कीमत Pi (π) में',
        priceHint: 'प्रतिदिन, कार्य या यूनिट की अपनी Pi (π) दर लिखें।',
        locationPlaceholder: 'सेवा शहर / रूट',
      },
    },
  },
  'Real Estate & Property': {
    defaultUnit: 'sq.ft',
    suggestedUnits: ['sq.ft', 'acres', 'months', 'units', 'lots'],
    need: {
      en: {
        titleLabel: 'What property, shop, flat, or land do you need?',
        titlePlaceholder: 'e.g., Need 1,000 sq.ft warehouse on rent or 2BHK flat',
        quantityLabel: 'Area / Duration',
        detailsLabel: 'Property requirements & preferred locality',
        detailsPlaceholder: 'Specify buy or rent, carpet area, road access, electricity/water needs…',
        specsLabel: 'Key Property Specs (optional)',
        specsPlaceholder: 'e.g., Ground floor shop, 3-phase power, clear title deed',
        priceLabel: 'Your Pi (π) Budget',
        priceHint: 'Enter your Pi (π) budget per sq.ft, per month, or total.',
        locationPlaceholder: 'Preferred Locality & City',
      },
      hi: {
        titleLabel: 'आपको कौन-सी प्रॉपर्टी, दुकान, फ्लैट या ज़मीन चाहिए?',
        titlePlaceholder: 'उदा., किराए पर 1000 sq.ft गोदाम या 2BHK फ्लैट चाहिए',
        quantityLabel: 'क्षेत्रफल / अवधि',
        detailsLabel: 'प्रॉपर्टी की ज़रूरत और पसंदीदा क्षेत्र लिखें',
        detailsPlaceholder: 'खरीदना या किराया, एरिया, रोड एक्सेस और बिजली-पानी की ज़रूरत लिखें…',
        specsLabel: 'मुख्य शर्तें (वैकल्पिक)',
        specsPlaceholder: 'उदा., ग्राउंड फ्लोर दुकान, 3-फेज़ बिजली, क्लियर टाइटल',
        priceLabel: 'आपका Pi (π) बजट',
        priceHint: 'प्रति sq.ft, प्रतिमाह या कुल अपना Pi (π) बजट लिखें।',
        locationPlaceholder: 'पसंदीदा क्षेत्र और शहर',
      },
    },
    offer: {
      en: {
        titleLabel: 'What property, shop, warehouse, or land do you offer?',
        titlePlaceholder: 'e.g., Commercial Shop on Main Road — Ready for Rent / Sale',
        quantityLabel: 'Total Area / Units',
        detailsLabel: 'Property highlights, access & ownership terms',
        detailsPlaceholder: 'Describe dimensions, parking, water/power supply, and possession timeline…',
        specsLabel: 'Amenities / Legal Clarity (optional)',
        specsPlaceholder: 'e.g., Clear registered papers, 20ft road frontage, immediate possession',
        priceLabel: 'Your Asking Price in Pi (π)',
        priceHint: 'Enter your Pi (π) rent or sale price transparently.',
        locationPlaceholder: 'Property Address / City',
      },
      hi: {
        titleLabel: 'आप कौन-सी प्रॉपर्टी, दुकान, गोदाम या ज़मीन उपलब्ध कराते हैं?',
        titlePlaceholder: 'उदा., मेन रोड पर कमर्शियल दुकान — तुरंत किराए/बिक्री के लिए',
        quantityLabel: 'कुल क्षेत्रफल / यूनिट',
        detailsLabel: 'प्रॉपर्टी की खूबियाँ और शर्तें लिखें',
        detailsPlaceholder: 'साइज़, पार्किंग, बिजली-पानी और कब्ज़े का समय लिखें…',
        specsLabel: 'सुविधाएँ / कागज़ात (वैकल्पिक)',
        specsPlaceholder: 'उदा., क्लियर रजिस्टर्ड पेपर, मेन रोड फ्रंट, तुरंत पज़ेशन',
        priceLabel: 'आपकी अपेक्षित कीमत Pi (π) में',
        priceHint: 'किराया या बिक्री की अपनी Pi (π) कीमत दर्ज करें।',
        locationPlaceholder: 'प्रॉपर्टी का पता / शहर',
      },
    },
  },
};

export function getCategoryFormPreset(categoryName: string): CategoryFormPreset {
  const exact = CATEGORY_PRESETS[categoryName];
  if (exact) return exact;

  // Smart keyword matching for custom or remaining built-in categories
  const lower = categoryName.toLowerCase();
  if (lower.includes('solar') || lower.includes('energy') || lower.includes('electronic') || lower.includes('it')) {
    return {
      ...DEFAULT_PRESET,
      defaultUnit: 'units',
      suggestedUnits: ['units', 'sets', 'jobs', 'hours', 'visits'],
    };
  }
  if (lower.includes('wholesale') || lower.includes('raw') || lower.includes('manufacturing')) {
    return {
      ...DEFAULT_PRESET,
      defaultUnit: 'lots',
      suggestedUnits: ['lots', 'tons', 'kg', 'units', 'containers'],
    };
  }
  if (lower.includes('import') || lower.includes('export') || lower.includes('logistics')) {
    return {
      ...DEFAULT_PRESET,
      defaultUnit: 'containers',
      suggestedUnits: ['containers', 'tons', 'lots', 'jobs', 'units'],
    };
  }
  if (lower.includes('machinery') || lower.includes('tools')) {
    return {
      ...DEFAULT_PRESET,
      defaultUnit: 'sets',
      suggestedUnits: ['sets', 'units', 'days', 'jobs', 'hours'],
    };
  }
  if (lower.includes('health') || lower.includes('education') || lower.includes('hospitality') || lower.includes('event')) {
    return {
      ...DEFAULT_PRESET,
      defaultUnit: 'jobs',
      suggestedUnits: ['jobs', 'hours', 'days', 'visits', 'units'],
    };
  }

  return DEFAULT_PRESET;
}

export function getCategoryFormCopy(
  categoryName: string,
  type: ListingType,
  language: IntroLanguage
): CategoryFormCopy {
  const preset = getCategoryFormPreset(categoryName);
  const side = type === 'NEED' ? preset.need : preset.offer;
  return side[language] || side.en;
}
