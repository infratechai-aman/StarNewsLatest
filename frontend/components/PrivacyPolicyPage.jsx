'use client'

import { Shield, Database, Cookie, Link2, Lock, Mail, Image, Clock, FileText, User } from 'lucide-react'
import { Card, CardContent } from '@/components/ui/card'
import { useLanguage } from '@/contexts/LanguageContext'

const CONTENT = {
    en: {
        title: 'Privacy Policy Of',
        lastUpdated: 'Last updated: January 2026',
        s1Title: 'What personal data we collect and why we collect',
        s1p1: "When visitors leave comments on the site we collect the data shown in the comments form, and also the visitor's IP address and browser user agent string to help spam detection.",
        s1p2: 'An anonymized string created from your email address (also called a hash) may be provided to the Gravatar service to see if you are using it. The Gravatar service privacy policy is available here: https://automattic.com/privacy/. After approval of your comment, your profile picture is visible to the public in the context of your comment.',
        s2Title: 'Media',
        s2p1: 'If you upload images to the website, you should avoid uploading images with embedded location data (EXIF GPS) included. Visitors to the website can download and extract any location data from images on the website.',
        s3Title: 'Contact forms Cookies',
        s3p1: 'If you leave a comment on our site you may opt-in to saving your name, email address and website in cookies. These are for your convenience so that you do not have to fill in your details again when you leave another comment. These cookies will last for one year.',
        s3p2: 'If you have an account and you log in to this site, we will set a temporary cookie to determine if your browser accepts cookies. This cookie contains no personal data and is discarded when you close your browser.',
        s3p3: 'When you log in, we will also set up several cookies to save your login information and your screen display choices. Login cookies last for two days, and screen options cookies last for a year.',
        s3p4: 'If you select "Remember Me", your login will persist for two weeks. If you log out of your account, the login cookies will be removed.',
        s3p5: 'If you edit or publish an article, an additional cookie will be saved in your browser. This cookie includes no personal data and simply indicates the post ID of the article you just edited. It expires after 1 day.',
        s4Title: 'Embedded content from other websites',
        s4p1: 'Articles on this site may include embedded content (e.g. videos, images, articles, etc.). Embedded content from other websites behaves in the exact same way as if the visitor has visited the other website.',
        s4p2: 'These websites may collect data about you, use cookies, embed additional third-party tracking, and monitor your interaction with that embedded content, including tracing your interaction with the embedded content if you have an account and are logged in to that website.',
        analyticsTitle: 'Analytics',
        analyticsDesc: 'StarNews collects standard, aggregate readership and site performance metrics (such as page views and device compatibility) to keep our news portal fast and reliable.',
        shareTitle: 'Who we share your data with',
        shareDesc: 'We do not sell your personal information. Automated spam-detection, hosting, security, and advertising partners (including Google AdSense) process only the technical data necessary to deliver services or if you request a password reset.',
        s5Title: 'How long we retain your data',
        s5p1: 'If you leave a comment, the comment and its metadata are retained indefinitely. This is so we can recognize and approve any follow-up comments automatically instead of holding them in a moderation queue.',
        s5p2: 'For users that register on our website (if any), we also store the personal information they provide in their user profile. All users can see, edit, or delete their personal information at any time (except they cannot change their username). Website administrators can also see and edit that information.',
        s6Title: 'What rights you have over your data',
        s6p1: 'If you have an account on this site, or have left comments, you can request to receive an exported file of the personal data we hold about you, including any data you have provided to us. You can also request that we erase any personal data we hold about you. This does not include any data we are obliged to keep for administrative, legal, or security purposes.',
        adTitle: 'Advertising & Google AdSense',
        adp1: 'Third-party vendors, including Google, use cookies to serve ads based on a user’s prior visits to this website or other websites on the internet.',
        adp2: 'Google’s use of advertising cookies enables it and its partners to serve ads to users based on their visit to StarNews and other sites. You may opt out of personalized advertising by visiting Google Ads Settings (adssettings.google.com) or aboutads.info.',
        contactTitle: 'Contact Us',
        contactDesc: 'For privacy-related concerns or questions about this policy, please contact StarNews through our website or email us at:'
    },
    hi: {
        title: 'गोपनीयता नीति -',
        lastUpdated: 'अंतिम अद्यतन: जनवरी 2026',
        s1Title: 'हम कौन सा व्यक्तिगत डेटा एकत्र करते हैं और क्यों',
        s1p1: 'जब आगंतुक साइट पर टिप्पणियां छोड़ते हैं तो हम टिप्पणी फ़ॉर्म में दिखाए गए डेटा को एकत्र करते हैं, और स्पैम का पता लगाने में मदद करने के लिए आगंतुक का आईपी पता और ब्राउज़र उपयोगकर्ता एजेंट स्ट्रिंग भी एकत्र करते हैं।',
        s1p2: 'आपके ईमेल पते से बनाई गई एक गुमनाम स्ट्रिंग (जिसे हैश भी कहा जाता है) Gravatar सेवा को यह देखने के लिए प्रदान की जा सकती है कि आप इसका उपयोग कर रहे हैं या नहीं। Gravatar सेवा की गोपनीयता नीति यहां उपलब्ध है: https://automattic.com/privacy/। आपकी टिप्पणी की स्वीकृति के बाद, आपकी टिप्पणी के संदर्भ में आपकी प्रोफ़ाइल तस्वीर जनता को दिखाई देती है।',
        s2Title: 'मीडिया',
        s2p1: 'यदि आप वेबसाइट पर चित्र अपलोड करते हैं, तो आपको एम्बेडेड स्थान डेटा (EXIF GPS) शामिल छवियों को अपलोड करने से बचना चाहिए। वेबसाइट के आगंतुक वेबसाइट पर छवियों से किसी भी स्थान डेटा को डाउनलोड और निकाल सकते हैं।',
        s3Title: 'संपर्क फ़ॉर्म और कुकीज़',
        s3p1: 'यदि आप हमारी साइट पर कोई टिप्पणी छोड़ते हैं तो आप कुकीज़ में अपना नाम, ईमेल पता और वेबसाइट सहेजने का विकल्प चुन सकते हैं। ये आपकी सुविधा के लिए हैं ताकि जब आप कोई अन्य टिप्पणी छोड़ें तो आपको अपना विवरण दोबारा न भरना पड़े। ये कुकीज़ एक वर्ष तक रहती हैं।',
        s3p2: 'यदि आपके पास एक खाता है और आप इस साइट पर लॉग इन करते हैं, तो हम यह निर्धारित करने के लिए एक अस्थायी कुकी सेट करेंगे कि आपका ब्राउज़र कुकीज़ स्वीकार करता है या नहीं। इस कुकी में कोई व्यक्तिगत डेटा नहीं होता है और ब्राउज़र बंद करने पर यह हट जाती है।',
        s3p3: 'जब आप लॉग इन करते हैं, तो हम आपकी लॉगिन जानकारी और स्क्रीन डिस्प्ले विकल्पों को सहेजने के लिए कई कुकीज़ भी सेट करते हैं। लॉगिन कुकीज़ दो दिनों तक चलती हैं, और स्क्रीन विकल्प कुकीज़ एक वर्ष तक चलती हैं।',
        s3p4: 'यदि आप "मुझे याद रखें" (Remember Me) चुनते हैं, तो आपका लॉगिन दो सप्ताह तक बना रहेगा। यदि आप अपने खाते से लॉग आउट करते हैं, तो लॉगिन कुकीज़ हटा दी जाएंगी।',
        s3p5: 'यदि आप किसी लेख को संपादित या प्रकाशित करते हैं, तो आपके ब्राउज़र में एक अतिरिक्त कुकी सहेजी जाएगी। इस कुकी में कोई व्यक्तिगत डेटा नहीं होता है और यह केवल उस लेख की पोस्ट आईडी दर्शाती है जिसे आपने अभी संपादित किया है। यह 1 दिन बाद समाप्त हो जाती है।',
        s4Title: 'अन्य वेबसाइटों से एम्बेडेड सामग्री',
        s4p1: 'इस साइट के लेखों में एम्बेडेड सामग्री (जैसे वीडियो, चित्र, लेख आदि) शामिल हो सकती है। अन्य वेबसाइटों से एम्बेडेड सामग्री ठीक उसी तरह व्यवहार करती है जैसे आगंतुक ने दूसरी वेबसाइट का दौरा किया हो।',
        s4p2: 'ये वेबसाइटें आपके बारे में डेटा एकत्र कर सकती हैं, कुकीज़ का उपयोग कर सकती हैं, अतिरिक्त तृतीय-पक्ष ट्रैकिंग एम्बेड कर सकती हैं, और उस एम्बेडेड सामग्री के साथ आपकी बातचीत की निगरानी कर सकती हैं, जिसमें यह भी शामिल है कि यदि आपके पास खाता है और आप उस वेबसाइट में लॉग इन हैं तो आपकी बातचीत को ट्रैक करना।',
        analyticsTitle: 'विश्लेषण (Analytics)',
        analyticsDesc: 'StarNews वेबसाइट को तेज़ और विश्वसनीय बनाए रखने के लिए पाठक संख्या और साइट प्रदर्शन से जुड़े सामान्य आंकड़े एकत्र करता है।',
        shareTitle: 'हम आपका डेटा किसके साथ साझा करते हैं',
        shareDesc: 'हम आपका व्यक्तिगत डेटा नहीं बेचते हैं। स्पैम-रोधी सुरक्षा, होस्टिंग और विज्ञापन साझेदार (Google AdSense सहित) केवल सेवाएं प्रदान करने के लिए आवश्यक तकनीकी डेटा संसाधित करते हैं।',
        s5Title: 'हम आपके डेटा को कब तक बनाए रखते हैं',
        s5p1: 'यदि आप कोई टिप्पणी छोड़ते हैं, तो टिप्पणी और उसका मेटाडेटा अनिश्चित काल तक बनाए रखा जाता है। यह इसलिए है ताकि हम किसी भी अनुवर्ती टिप्पणी को मॉडरेशन कतार में रखने के बजाय स्वचालित रूप से पहचान और स्वीकृत कर सकें।',
        s5p2: 'जो उपयोगकर्ता हमारी वेबसाइट पर पंजीकरण करते हैं (यदि कोई हों), हम उनके उपयोगकर्ता प्रोफ़ाइल में उनके द्वारा प्रदान की गई व्यक्तिगत जानकारी भी संग्रहीत करते हैं। सभी उपयोगकर्ता किसी भी समय अपनी व्यक्तिगत जानकारी देख, संपादित या हटा सकते हैं (सिवाय इसके कि वे अपना उपयोगकर्ता नाम नहीं बदल सकते)। वेबसाइट व्यवस्थापक भी उस जानकारी को देख और संपादित कर सकते हैं।',
        s6Title: 'आपके डेटा पर आपके क्या अधिकार हैं',
        s6p1: 'यदि आपके पास इस साइट पर एक खाता है, या आपने टिप्पणियां छोड़ी हैं, तो आप हमारे पास मौजूद आपके व्यक्तिगत डेटा की निर्यातित फ़ाइल प्राप्त करने का अनुरोध कर सकते हैं, जिसमें आपके द्वारा हमें प्रदान किया गया कोई भी डेटा शामिल है। आप यह भी अनुरोध कर सकते हैं कि हम आपके बारे में रखे गए किसी भी व्यक्तिगत डेटा को मिटा दें। इसमें कोई भी ऐसा डेटा शामिल नहीं है जिसे हम प्रशासनिक, कानूनी या सुरक्षा उद्देश्यों के लिए रखने के लिए बाध्य हैं।',
        adTitle: 'विज्ञापन और Google AdSense',
        adp1: 'Google सहित तृतीय-पक्ष विक्रेता आपकी इस वेबसाइट या अन्य वेबसाइटों पर पिछली विज़िट के आधार पर विज्ञापन दिखाने के लिए कुकीज़ का उपयोग करते हैं।',
        adp2: 'विज्ञापन कुकीज़ के उपयोग से Google और उसके साझेदार आपकी StarNews और अन्य साइटों पर विज़िट के आधार पर विज्ञापन दिखा सकते हैं। आप Google Ads Settings (adssettings.google.com) या aboutads.info पर जाकर वैयक्तिकृत विज्ञापनों से ऑप्ट-आउट कर सकते हैं।',
        contactTitle: 'संपर्क करें',
        contactDesc: 'गोपनीयता संबंधी चिंताओं या इस नीति के बारे में प्रश्नों के लिए, कृपया हमारी वेबसाइट के माध्यम से StarNews से संपर्क करें:'
    },
    mr: {
        title: 'गोपनीयता धोरण -',
        lastUpdated: 'शेवटचे अद्यतन: जानेवारी 2026',
        s1Title: 'आम्ही कोणता वैयक्तिक डेटा गोळा करतो आणि का',
        s1p1: 'जेव्हा वापरकर्ते साइटवर टिप्पण्या देतात तेव्हा आम्ही कमेंट फॉर्ममध्ये दर्शविलेला डेटा तसेच स्पॅम ओळखण्यासाठी वापरकर्त्याचा आयपी पत्ता आणि ब्राउझर युजर एजंट स्ट्रिंग गोळा करतो.',
        s1p2: 'तुमच्या ईमेल पत्त्यावरून तयार केलेली अनामित स्ट्रिंग (हॅश) तुम्ही Gravatar सेवा वापरत आहात का हे पाहण्यासाठी दिली जाऊ शकते. Gravatar सेवेचे गोपनीयता धोरण येथे उपलब्ध आहे: https://automattic.com/privacy/. तुमची टिप्पणी मंजूर झाल्यानंतर तुमचे प्रोफाइल चित्र लोकांसमोर दृश्यमान होते.',
        s2Title: 'मीडिया',
        s2p1: 'आपण वेबसाइटवर छायाचित्रे अपलोड केल्यास, एम्बेड केलेले स्थान डेटा (EXIF GPS) असलेल्या प्रतिमा अपलोड करणे टाळावे. वेबसाइटचे अभ्यागत वेबसाइटवरील प्रतिमांमधून कोणताही स्थान डेटा डाउनलोड करून काढू शकतात.',
        s3Title: 'संपर्क फॉर्म आणि कुकीज',
        s3p1: 'आपण आमच्या साइटवर टिप्पणी दिल्यास आपले नाव, ईमेल आणि वेबसाइट कुकीजमध्ये जतन करण्याचा पर्याय निवडू शकता. हे आपल्या सोयीसाठी आहे जेणेकरून पुढील वेळी आपल्याला तपशील पुन्हा भरावे लागणार नाहीत. या कुकीज एक वर्ष टिकतात.',
        s3p2: 'आपल्याकडे खाते असल्यास आणि आपण या साइटवर लॉग इन केल्यास, आपला ब्राउझर कुकीज स्वीकारतो का हे तपासण्यासाठी आम्ही एक तात्पुरती कुकी सेट करतो. यामध्ये कोणताही वैयक्तिक डेटा नसतो.',
        s3p3: 'लॉग इन केल्यावर तुमची लॉगिन माहिती आणि स्क्रीन डिस्प्ले पर्याय जतन करण्यासाठी अनेक कुकीज सेट केल्या जातात. लॉगिन कुकीज दोन दिवस टिकतात आणि स्क्रीन पर्याय कुकीज एक वर्ष टिकतात.',
        s3p4: 'तुम्ही "Remember Me" निवडल्यास तुमचे लॉगिन दोन आठवडे टिकेल. खात्यातून लॉग आउट केल्यास लॉगिन कुकीज काढून टाकल्या जातात.',
        s3p5: 'तुम्ही लेख संपादित किंवा प्रकाशित केल्यास तुमच्या ब्राउझरमध्ये एक अतिरिक्त कुकी जतन केली जाते. यामध्ये वैयक्तिक डेटा नसतो आणि ती फक्त पोस्ट आयडी दर्शवते. ती १ दिवसानंतर कालबाह्य होते.',
        s4Title: 'इतर वेबसाइट्सवरील एम्बेड केलेली सामग्री',
        s4p1: 'या साइटवरील लेखांमध्ये एम्बेड केलेली सामग्री समाविष्ट असू शकते (उदा. व्हिडिओ, प्रतिमा, लेख इ.). इतर वेबसाइट्सवरील एम्बेड केलेली सामग्री अशा प्रकारे वागते जणू काही आपण थेट त्या वेबसाइटला भेट दिली आहे.',
        s4p2: 'या वेबसाइट्स आपल्याबद्दल डेटा गोळा करू शकतात, कुकीज वापरू शकतात, अतिरिक्त तृतीय-पक्ष ट्रॅकिंग एम्बेड करू शकतात आणि तुम्ही त्या वेबसाइटवर लॉग इन असल्यास तुमचा संवाद ट्रॅक करू शकतात.',
        analyticsTitle: 'विश्लेषण (Analytics)',
        analyticsDesc: 'StarNews वेबसाइट वेगवान आणि विश्वासार्ह ठेवण्यासाठी एकत्रित वाचक संख्या आणि कामगिरीची आकडेवारी वापरते.',
        shareTitle: 'आम्ही तुमचा डेटा कोणासोबत शेअर करतो',
        shareDesc: 'आम्ही तुमची वैयक्तिक माहिती विकत नाही. स्पॅम-प्रतिबंधक, होस्टिंग आणि जाहिरात भागीदार (Google AdSense सह) केवळ सेवा देण्यासाठी आवश्यक तांत्रिक डेटा प्रक्रिया करतात.',
        s5Title: 'आम्ही आपला डेटा किती काळ ठेवतो',
        s5p1: 'आपण टिप्पणी दिल्यास, ती टिप्पणी आणि मेटाडेटा अनिश्चित काळासाठी राखून ठेवला जातो जेणेकरून पुढील टिप्पण्या आपोआप मंजूर केल्या जाऊ शकतील.',
        s5p2: 'आमच्या वेबसाइटवर नोंदणी करणाऱ्या वापरकर्त्यांची वैयक्तिक माहिती त्यांच्या प्रोफाइलमध्ये जतन केली जाते. सर्व वापरकर्ते आपली माहिती कधीही पाहू, संपादित करू किंवा हटवू शकतात (फक्त वापरकर्तानाव बदलता येत नाही). वेबसाइट प्रशासकही ही माहिती पाहू आणि संपादित करू शकतात.',
        s6Title: 'आपल्या डेटावर आपले काय अधिकार आहेत',
        s6p1: 'तुमचे या साइटवर खाते असल्यास किंवा तुम्ही टिप्पण्या दिल्या असल्यास, तुम्ही आम्हाला दिलेल्या डेटासह तुमच्या वैयक्तिक डेटाची निर्यात केलेली फाइल मागवू शकता किंवा डेटा हटवण्याची विनंती करू शकता. यामध्ये प्रशासकीय, कायदेशीर किंवा सुरक्षा कारणांसाठी ठेवणे बंधनकारक असलेल्या डेटाचा समावेश नाही.',
        adTitle: 'जाहिराती आणि Google AdSense',
        adp1: 'Google सह तृतीय-पक्ष विक्रेते या वेबसाइटला किंवा इंटरनेटवरील इतर वेबसाइटना दिलेल्या मागील भेटींवर आधारित जाहिराती दाखवण्यासाठी कुकीज वापरतात.',
        adp2: 'जाहिरात कुकीजमुळे Google आणि त्यांचे भागीदार आपल्या StarNews व इतर साइटवरील भेटींवर आधारित जाहिराती दाखवू शकतात. आपण Google Ads Settings (adssettings.google.com) किंवा aboutads.info येथे जाऊन वैयक्तिकृत जाहिराती बंद करू शकता.',
        contactTitle: 'आमच्याशी संपर्क साधा',
        contactDesc: 'गोपनीयतेशी संबंधित समस्या किंवा या धोरणाबद्दल प्रश्नांसाठी, कृपया आमच्या वेबसाइटद्वारे किंवा ईमेलद्वारे StarNews शी संपर्क साधा:'
    }
}

const PrivacyPolicyPage = () => {
    const { language } = useLanguage()
    const c = CONTENT[language] || CONTENT.en

    return (
        <div className="max-w-4xl mx-auto px-4 py-8">
            {/* Header */}
            <div className="text-center mb-10">
                <h1 className="text-3xl md:text-4xl font-bold text-gray-900 mb-3">
                    {c.title} <span className="text-red-600">StarNews</span>
                </h1>
                <p className="text-gray-600">
                    {c.lastUpdated}
                </p>
            </div>

            {/* What personal data we collect and why we collect */}
            <section className="mb-8">
                <div className="flex items-center gap-3 mb-4">
                    <div className="p-2 bg-blue-100 rounded-lg">
                        <Database className="h-5 w-5 text-blue-600" />
                    </div>
                    <h2 className="text-xl font-bold text-gray-900">{c.s1Title}</h2>
                </div>
                <Card>
                    <CardContent className="p-6 space-y-4 text-gray-700">
                        <p>{c.s1p1}</p>
                        <p>{c.s1p2}</p>
                    </CardContent>
                </Card>
            </section>

            {/* Media */}
            <section className="mb-8">
                <div className="flex items-center gap-3 mb-4">
                    <div className="p-2 bg-green-100 rounded-lg">
                        <Image className="h-5 w-5 text-green-600" />
                    </div>
                    <h2 className="text-xl font-bold text-gray-900">{c.s2Title}</h2>
                </div>
                <Card>
                    <CardContent className="p-6 text-gray-700">
                        <p>{c.s2p1}</p>
                    </CardContent>
                </Card>
            </section>

            {/* Contact forms Cookies */}
            <section className="mb-8">
                <div className="flex items-center gap-3 mb-4">
                    <div className="p-2 bg-orange-100 rounded-lg">
                        <Cookie className="h-5 w-5 text-orange-600" />
                    </div>
                    <h2 className="text-xl font-bold text-gray-900">{c.s3Title}</h2>
                </div>
                <Card>
                    <CardContent className="p-6 space-y-4 text-gray-700">
                        <p>{c.s3p1}</p>
                        <p>{c.s3p2}</p>
                        <p>{c.s3p3}</p>
                        <p>{c.s3p4}</p>
                        <p>{c.s3p5}</p>
                    </CardContent>
                </Card>
            </section>

            {/* Embedded content from other websites */}
            <section className="mb-8">
                <div className="flex items-center gap-3 mb-4">
                    <div className="p-2 bg-purple-100 rounded-lg">
                        <Link2 className="h-5 w-5 text-purple-600" />
                    </div>
                    <h2 className="text-xl font-bold text-gray-900">{c.s4Title}</h2>
                </div>
                <Card>
                    <CardContent className="p-6 space-y-4 text-gray-700">
                        <p>{c.s4p1}</p>
                        <p>{c.s4p2}</p>
                    </CardContent>
                </Card>
            </section>

            {/* Analytics */}
            <section className="mb-8">
                <div className="flex items-center gap-3 mb-4">
                    <div className="p-2 bg-sky-100 rounded-lg">
                        <FileText className="h-5 w-5 text-sky-600" />
                    </div>
                    <h2 className="text-xl font-bold text-gray-900">{c.analyticsTitle}</h2>
                </div>
                <Card>
                    <CardContent className="p-6 text-gray-700">
                        <p>{c.analyticsDesc}</p>
                    </CardContent>
                </Card>
            </section>

            {/* Who we share your data with */}
            <section className="mb-8">
                <div className="flex items-center gap-3 mb-4">
                    <div className="p-2 bg-indigo-100 rounded-lg">
                        <Lock className="h-5 w-5 text-indigo-600" />
                    </div>
                    <h2 className="text-xl font-bold text-gray-900">{c.shareTitle}</h2>
                </div>
                <Card>
                    <CardContent className="p-6 text-gray-700">
                        <p>{c.shareDesc}</p>
                    </CardContent>
                </Card>
            </section>

            {/* How long we retain your data */}
            <section className="mb-8">
                <div className="flex items-center gap-3 mb-4">
                    <div className="p-2 bg-teal-100 rounded-lg">
                        <Clock className="h-5 w-5 text-teal-600" />
                    </div>
                    <h2 className="text-xl font-bold text-gray-900">{c.s5Title}</h2>
                </div>
                <Card>
                    <CardContent className="p-6 space-y-4 text-gray-700">
                        <p>{c.s5p1}</p>
                        <p>{c.s5p2}</p>
                    </CardContent>
                </Card>
            </section>

            {/* What rights you have over your data */}
            <section className="mb-8">
                <div className="flex items-center gap-3 mb-4">
                    <div className="p-2 bg-red-100 rounded-lg">
                        <User className="h-5 w-5 text-red-600" />
                    </div>
                    <h2 className="text-xl font-bold text-gray-900">{c.s6Title}</h2>
                </div>
                <Card className="border-l-4 border-l-red-500">
                    <CardContent className="p-6 text-gray-700">
                        <p>{c.s6p1}</p>
                    </CardContent>
                </Card>
            </section>

            {/* Advertising & Google AdSense */}
            <section className="mb-8">
                <div className="flex items-center gap-3 mb-4">
                    <div className="p-2 bg-amber-100 rounded-lg">
                        <Shield className="h-5 w-5 text-amber-600" />
                    </div>
                    <h2 className="text-xl font-bold text-gray-900">{c.adTitle}</h2>
                </div>
                <Card>
                    <CardContent className="p-6 space-y-4 text-gray-700">
                        <p>{c.adp1}</p>
                        <p>{c.adp2}</p>
                    </CardContent>
                </Card>
            </section>

            {/* Contact */}
            <section>
                <Card className="bg-gray-50">
                    <CardContent className="p-6">
                        <div className="flex items-center gap-3 mb-3">
                            <Mail className="h-5 w-5 text-red-600" />
                            <h3 className="font-bold text-gray-900">{c.contactTitle}</h3>
                        </div>
                        <p className="text-gray-700 text-sm">
                            {c.contactDesc}
                        </p>
                        <p className="text-red-600 font-medium mt-2">
                            contact@starnews.in | +91 70208 73300
                        </p>
                    </CardContent>
                </Card>
            </section>
        </div>
    )
}

export default PrivacyPolicyPage
