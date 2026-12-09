'use client'

import { Building2, Users, Target, Mail, Phone, MapPin, Award, Newspaper, Briefcase, BookOpen, Heart, FileText, Globe, Smartphone } from 'lucide-react'
import { Card, CardContent } from '@/components/ui/card'
import { useLanguage } from '@/contexts/LanguageContext'

const AboutUsPage = () => {
    const { language } = useLanguage()

    const coverageAreas = [
        {
            icon: Building2,
            title: language === 'mr' ? 'प्रशासन आणि पायाभूत सुविधा' : language === 'hi' ? 'शासन और बुनियादी ढांचा' : 'Governance & Infrastructure',
            color: 'green'
        },
        {
            icon: BookOpen,
            title: language === 'mr' ? 'शिक्षण आणि आरोग्य' : language === 'hi' ? 'शिक्षा और स्वास्थ्य सेवा' : 'Education & Healthcare',
            color: 'blue'
        },
        {
            icon: Heart,
            title: language === 'mr' ? 'पर्यावरण आणि जनहित' : language === 'hi' ? 'पर्यावरण और जनहित' : 'Environment & Public Interest',
            color: 'red'
        },
        {
            icon: Briefcase,
            title: language === 'mr' ? 'व्यापार आणि तंत्रज्ञान' : language === 'hi' ? 'व्यापार और तकनीक' : 'Business & Technology',
            color: 'purple'
        },
        {
            icon: Award,
            title: language === 'mr' ? 'खेळ आणि मनोरंजन' : language === 'hi' ? 'खेल और मनोरंजन' : 'Sports & Entertainment',
            color: 'orange'
        },
        {
            icon: FileText,
            title: language === 'mr' ? 'गुन्हे आणि स्थानिक बातम्या' : language === 'hi' ? 'अपराध और स्थानीय समाचार' : 'Crime & Local News',
            color: 'pink'
        }
    ]

    return (
        <div className="max-w-6xl mx-auto px-4 py-8">
            {/* Hero Section with Image */}
            <div className="text-center mb-12">
                <h1 className="text-4xl md:text-5xl font-bold text-gray-900 mb-4">
                    {language === 'mr' ? (
                        <>StarNews <span className="text-red-600">बद्दल</span></>
                    ) : language === 'hi' ? (
                        <>StarNews के <span className="text-red-600">बारे में</span></>
                    ) : (
                        <>About <span className="text-red-600">StarNews</span></>
                    )}
                </h1>
                <p className="text-lg text-gray-600 max-w-3xl mx-auto">
                    {language === 'mr'
                        ? 'विश्वसनीय, नैतिक आणि प्रभावी पत्रकारिता'
                        : language === 'hi'
                        ? 'विश्वसनीय, नैतिक और प्रभावशाली पत्रकारिता'
                        : 'Credible, Ethical, and Impactful Journalism'}
                </p>
            </div>

            {/* About Section with Image */}
            <section className="mb-12">
                <Card className="border-l-4 border-l-red-600 overflow-hidden">
                    <CardContent className="p-0">
                        <div className="md:flex">
                            <div className="md:w-1/3">
                                <img
                                    src="https://images.unsplash.com/photo-1504711434969-e33886168f5c?w=600"
                                    alt="StarNews Newsroom"
                                    className="w-full h-64 md:h-full object-cover"
                                />
                            </div>
                            <div className="md:w-2/3 p-6 md:p-8">
                                <div className="flex items-start gap-4">
                                    <div className="p-3 bg-red-100 rounded-lg shrink-0">
                                        <Newspaper className="h-8 w-8 text-red-600" />
                                    </div>
                                    <div className="space-y-4">
                                        <h2 className="text-2xl font-bold text-gray-900">
                                            {language === 'mr' ? 'आम्ही कोण आहोत' : language === 'hi' ? 'हम कौन हैं' : 'Who We Are'}
                                        </h2>
                                        <p className="text-gray-700 leading-relaxed">
                                            {language === 'mr'
                                                ? 'StarNews हे पुणे आणि पलीकडील अचूक, निष्पक्ष आणि वेळेवर बातम्या पोहोचवणारे एक वेगाने वाढणारे डिजिटल न्यूज प्लॅटफॉर्म आहे. आजच्या डिजिटल युगात, जिथे माहिती प्रकाशाच्या वेगाने प्रवास करते, तिथे आमच्या वाचकांना विश्वासार्ह आणि अर्थपूर्ण पत्रकारितेद्वारे अद्ययावत ठेवणे हे आमचे ध्येय आहे.'
                                                : language === 'hi'
                                                ? 'StarNews पुणे और उससे आगे की सटीक, निष्पक्ष और समय पर खबरें पहुंचाने के लिए समर्पित एक तेजी से बढ़ता डिजिटल न्यूज़ प्लेटफॉर्म है। आज के डिजिटल युग में, जहां जानकारी बिजली की गति से फैलती है, हमारा उद्देश्य विश्वसनीय और सार्थक पत्रकारिता के माध्यम से पाठकों को जागरूक रखना है।'
                                                : "StarNews is a fast-growing digital news platform dedicated to delivering accurate, unbiased, and timely news from Pune and beyond. In today's digital era, where information travels at lightning speed, we aim to keep our readers informed with reliable and meaningful journalism."}
                                        </p>
                                        <p className="text-gray-700 leading-relaxed">
                                            {language === 'mr'
                                                ? 'आम्ही स्थानिक पुणे बातम्यांवर — जसे की नागरी समस्या, विकास प्रकल्प, शिक्षण, आरोग्यसेवा, संस्कृती, पर्यावरण आणि स्थानिक राजकारण — यांवर विशेष भर देतो, तसेच राजकारण, व्यापार, खेळ, मनोरंजन, तंत्रज्ञान आणि विज्ञान यांसारख्या राष्ट्रीय व आंतरराष्ट्रीय घडामोडींचेही कव्हरेज करतो. आमचा विश्वास सोपा आहे — मजबूत स्थानिक बातम्या मजबूत राष्ट्रीय जागरूकता घडवतात.'
                                                : language === 'hi'
                                                ? 'हम नागरिक मुद्दों, विकास परियोजनाओं, शिक्षा, स्वास्थ्य सेवा, संस्कृति, पर्यावरण और स्थानीय राजनीति सहित पुणे की स्थानीय खबरों पर विशेष ध्यान देते हैं, साथ ही राजनीति, व्यापार, खेल, मनोरंजन, तकनीक और विज्ञान जैसे राष्ट्रीय व अंतर्राष्ट्रीय विषयों को भी कवर करते हैं। हमारा मानना सरल है — सशक्त स्थानीय खबरें सशक्त राष्ट्रीय जागरूकता का निर्माण करती हैं।'
                                                : 'We focus strongly on local Pune news, including civic issues, development projects, education, healthcare, culture, environment, and local politics, while also covering national and international affairs such as politics, business, sports, entertainment, technology, and science. Our belief is simple—strong local news builds strong national awareness.'}
                                        </p>
                                        <p className="text-gray-700 leading-relaxed">
                                            {language === 'mr'
                                                ? 'StarNews हे एक आधुनिक डिजिटल मीडिया प्लॅटफॉर्म आहे जे विश्वसनीय, नैतिक आणि प्रभावी पत्रकारितेसाठी वचनबद्ध आहे. स्थानिक पत्रकारिता मजबूत करण्याच्या दृष्टीने स्थापन केलेले हे व्यासपीठ पुण्याच्या सामाजिक, सांस्कृतिक, आर्थिक आणि राजकीय परिस्थितीचे सर्वसमावेशक कव्हरेज प्रदान करते आणि राष्ट्रीय आणि जागतिक स्तरावर मजबूत उपस्थिती राखते.'
                                                : language === 'hi'
                                                ? 'StarNews एक आधुनिक डिजिटल मीडिया प्लेटफ़ॉर्म है जो विश्वसनीय, नैतिक और प्रभावशाली पत्रकारिता के लिए प्रतिबद्ध है। स्थानीय पत्रकारिता को सुदृढ़ करने के दृष्टिकोण से स्थापित, यह मंच राष्ट्रीय और वैश्विक समाचारों में मजबूत उपस्थिति बनाए रखते हुए पुणे के सामाजिक, सांस्कृतिक, आर्थिक और राजनीतिक परिदृश्य का व्यापक कवरेज प्रदान करता है।'
                                                : "StarNews is a modern digital media platform committed to credible, ethical, and impactful journalism. Established with a vision to strengthen local journalism, the platform delivers comprehensive coverage of Pune's social, cultural, economic, and political landscape while maintaining strong national and global news presence."}
                                        </p>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </CardContent>
                </Card>
            </section>

            {/* Editorial Philosophy */}
            <section className="mb-12">
                <Card className="hover:shadow-lg transition-shadow bg-gradient-to-r from-blue-50 to-white">
                    <CardContent className="p-6 space-y-3">
                        <div className="flex items-center gap-3 mb-2">
                            <div className="p-2 bg-blue-100 rounded-lg">
                                <Target className="h-6 w-6 text-blue-600" />
                            </div>
                            <h3 className="text-xl font-bold text-gray-900">
                                {language === 'mr' ? 'आमचे संपादकीय तत्त्वज्ञान' : language === 'hi' ? 'हमारा संपादकीय दर्शन' : 'Our Editorial Philosophy'}
                            </h3>
                        </div>
                        <p className="text-gray-700 leading-relaxed">
                            {language === 'mr'
                                ? 'आमचे संपादकीय तत्त्वज्ञान अचूकता, निष्पक्षता आणि वेग यावर आधारित आहे. आम्ही प्रशासन, पायाभूत सुविधा, शिक्षण, आरोग्य सेवा, पर्यावरण, गुन्हेगारी, व्यापार, तंत्रज्ञान, खेळ आणि मनोरंजन यासह अनेक श्रेणींमध्ये वस्तुस्थितीवर आधारित रिपोर्टिंग आणि सखोल विश्लेषणाला प्राधान्य देतो.'
                                : language === 'hi'
                                ? 'हमारा संपादकीय दर्शन सटीकता, तटस्थता और गति पर आधारित है। हम शासन, बुनियादी ढांचे, शिक्षा, स्वास्थ्य सेवा, पर्यावरण, अपराध, व्यापार, प्रौद्योगिकी, खेल और मनोरंजन सहित कई श्रेणियों में तथ्य-आधारित रिपोर्टिंग और गहन विश्लेषण को प्राथमिकता देते हैं।'
                                : 'Our editorial philosophy is built on accuracy, neutrality, and speed. We prioritize fact-based reporting and in-depth analysis across multiple categories including governance, infrastructure, education, healthcare, environment, crime, business, technology, sports, and entertainment.'}
                        </p>
                        <p className="text-gray-700 leading-relaxed">
                            {language === 'mr'
                                ? 'समर्पित संपादकीय टीम आणि स्थानिक बातमीदारांच्या वाढत्या नेटवर्कसह, प्रत्येक बातमी तथ्य-तपासणी केलेली, निष्पक्ष आणि सामाजिकदृष्ट्या जबाबदार असल्याची आम्ही खात्री करतो.'
                                : language === 'hi'
                                ? 'एक समर्पित संपादकीय टीम और स्थानीय संवाददाताओं के बढ़ते नेटवर्क के साथ, हम सुनिश्चित करते हैं कि हर खबर तथ्य-जांची हुई, निष्पक्ष और सामाजिक रूप से जिम्मेदार हो।'
                                : 'With a dedicated editorial team and a growing network of local correspondents, we ensure every news story is fact-checked, unbiased, and socially responsible.'}
                        </p>
                    </CardContent>
                </Card>
            </section>

            {/* Our Focus Areas */}
            <section className="mb-12">
                <h2 className="text-2xl font-bold text-gray-900 mb-6 text-center">
                    {language === 'mr' ? 'आमचे कव्हरेज क्षेत्र' : language === 'hi' ? 'हमारे कवरेज क्षेत्र' : 'Our Coverage Areas'}
                </h2>
                <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {coverageAreas.map((item, index) => (
                        <Card key={index} className="hover:shadow-lg transition-shadow">
                            <CardContent className="p-4 flex items-center gap-3">
                                <div className={`p-2 bg-${item.color}-100 rounded-lg`}>
                                    <item.icon className={`h-5 w-5 text-${item.color}-600`} />
                                </div>
                                <span className="font-medium text-gray-900">{item.title}</span>
                            </CardContent>
                        </Card>
                    ))}
                </div>
            </section>

            {/* Digital Presence */}
            <section className="mb-12">
                <Card className="bg-gradient-to-r from-purple-50 to-white border-l-4 border-l-purple-600">
                    <CardContent className="p-6 md:p-8 space-y-3">
                        <div className="flex items-center gap-3 mb-2">
                            <div className="p-2 bg-purple-100 rounded-lg">
                                <Smartphone className="h-6 w-6 text-purple-600" />
                            </div>
                            <h2 className="text-2xl font-bold text-gray-900">
                                {language === 'mr' ? 'मोबाईल-प्रथम दृष्टिकोन' : language === 'hi' ? 'मोबाइल-प्रथम दृष्टिकोण' : 'Mobile-First Approach'}
                            </h2>
                        </div>
                        <p className="text-gray-700 leading-relaxed">
                            {language === 'mr'
                                ? 'StarNews पूर्णपणे मोबाईल-अनुकूल असून स्मार्टफोन, टॅब्लेट आणि डेस्कटॉपवर सहज उपलब्ध आहे. मजकूर, फोटो, व्हिडिओ आणि लाइव्ह अपडेट्स स्वरूपात बातम्या पोहोचवण्यासाठी आम्ही Facebook, Instagram, Twitter (X), WhatsApp आणि YouTube वर सक्रिय आहोत.'
                                : language === 'hi'
                                ? 'StarNews पूरी तरह मोबाइल-फ्रेंडली है और स्मार्टफोन, टैबलेट और डेस्कटॉप पर आसानी से उपलब्ध है। टेक्स्ट, फोटो, वीडियो और लाइव अपडेट फॉर्मेट में खबरें देने के लिए हम Facebook, Instagram, Twitter (X), WhatsApp और YouTube पर सक्रिय हैं।'
                                : 'StarNews is fully mobile-friendly and accessible across smartphones, tablets, and desktops. We are active on social media platforms like Facebook, Instagram, Twitter (X), WhatsApp, and YouTube to deliver news in text, photo, video, and live-update formats.'}
                        </p>
                        <p className="text-gray-700 leading-relaxed">
                            {language === 'mr'
                                ? 'मोबाईल-प्रथम दृष्टिकोन आणि आघाडीच्या सोशल मीडिया प्लॅटफॉर्मवर मजबूत उपस्थितीसह, StarNews कधीही, कुठेही बातम्यांमध्ये अखंड प्रवेश सुनिश्चित करते. आम्ही संवादात्मक सामग्री, मत स्तंभ, सर्वेक्षण आणि समुदाय-चालित कथांद्वारे आमच्या वाचकांशी जोडले जातो.'
                                : language === 'hi'
                                ? 'मोबाइल-प्रथम दृष्टिकोण और अग्रणी सोशल मीडिया प्लेटफॉर्म पर मजबूत उपस्थिति के साथ, StarNews कभी भी, कहीं भी समाचारों तक निर्बाध पहुंच सुनिश्चित करता है। हम इंटरैक्टिव सामग्री, राय कॉलम, पोल और समुदाय-संचालित कहानियों के माध्यम से अपने दर्शकों से सक्रिय रूप से जुड़ते हैं।'
                                : 'With a mobile-first approach and a strong presence across leading social media platforms, StarNews ensures seamless access to news anytime, anywhere. We actively engage with our audience through interactive content, opinion columns, polls, and community-driven stories.'}
                        </p>
                    </CardContent>
                </Card>
            </section>

            {/* Community & Citizen Journalism */}
            <section className="mb-12">
                <Card className="bg-gradient-to-r from-green-50 to-white border-l-4 border-l-green-600">
                    <CardContent className="p-6 md:p-8 space-y-3">
                        <div className="flex items-center gap-3 mb-2">
                            <div className="p-2 bg-green-100 rounded-lg">
                                <Users className="h-6 w-6 text-green-600" />
                            </div>
                            <h2 className="text-2xl font-bold text-gray-900">
                                {language === 'mr' ? 'नागरिक पत्रकारांचे सक्षमीकरण' : language === 'hi' ? 'नागरिक पत्रकारों का सशक्तिकरण' : 'Empowering Citizen Journalists'}
                            </h2>
                        </div>
                        <p className="text-gray-700 leading-relaxed">
                            {language === 'mr'
                                ? 'आम्ही वाचकांना स्थानिक कथा, समस्या आणि यशोगाथा शेअर करण्यासाठी आमंत्रित करून नागरिक सहभागाला प्रोत्साहन देतो.'
                                : language === 'hi'
                                ? 'हम पाठकों को स्थानीय कहानियां, मुद्दे और उपलब्धियां साझा करने के लिए आमंत्रित कर नागरिक भागीदारी को प्रोत्साहित करते हैं।'
                                : 'We encourage citizen participation by inviting readers to share local stories, issues, and achievements.'}
                        </p>
                        <p className="text-gray-700 leading-relaxed">
                            {language === 'mr'
                                ? 'नागरिक पत्रकारांना सक्षम करून आणि आमचे बातमीदार नेटवर्क विस्तारून, आम्ही तळागाळातील आवाज वाढवण्याचा आणि जागतिक प्रेक्षकांपर्यंत अस्सल स्थानिक कथा आणण्याचा प्रयत्न करतो.'
                                : language === 'hi'
                                ? 'नागरिक पत्रकारों को सशक्त बनाकर और अपने संवाददाता नेटवर्क का विस्तार करके, हम जमीनी स्तर की आवाजों को बुलंद करने और वैश्विक दर्शकों तक प्रामाणिक स्थानीय कहानियां लाने का प्रयास करते हैं।'
                                : 'By empowering citizen journalists and expanding our correspondent network, we strive to amplify grassroots voices and bring authentic local stories to a global audience.'}
                        </p>
                    </CardContent>
                </Card>
            </section>

            {/* Our Mission Statement */}
            <section className="mb-12">
                <Card className="bg-gray-50 border-t-4 border-t-red-600">
                    <CardContent className="p-6 md:p-8 text-center space-y-3">
                        <div className="flex justify-center mb-4">
                            <div className="p-3 bg-red-100 rounded-full">
                                <Globe className="h-8 w-8 text-red-600" />
                            </div>
                        </div>
                        <h2 className="text-2xl font-bold text-gray-900">
                            {language === 'mr' ? 'आमची दृष्टी' : language === 'hi' ? 'हमारा दृष्टिकोण' : 'Our Vision'}
                        </h2>
                        <p className="text-xl text-gray-700 leading-relaxed italic">
                            {language === 'mr'
                                ? '"StarNews जबाबदार पत्रकारिता, समुदाय सहभाग आणि पुण्याच्या खऱ्या भावनेचे प्रतिनिधित्व करते."'
                                : language === 'hi'
                                ? '"StarNews जिम्मेदार पत्रकारिता, सामुदायिक जुड़ाव और पुणे की वास्तविक भावना का प्रतीक है।"'
                                : '"StarNews stands for responsible journalism, community engagement, and the true spirit of Pune."'}
                        </p>
                        <p className="text-base font-bold text-red-600">
                            {language === 'mr'
                                ? 'StarNews – पुणेकरांचा आवाज. कारण पुणे हे केवळ एक शहर नाही, ती एक भावना आहे.'
                                : language === 'hi'
                                ? 'StarNews – पुणेकरों की आवाज़। क्योंकि पुणे सिर्फ एक शहर नहीं, एक एहसास है।'
                                : "StarNews – The Voice of Punekars. Because Pune is not just a city, it's an emotion."}
                        </p>
                    </CardContent>
                </Card>
            </section>

            {/* Contact Information */}
            <section>
                <Card className="border-t-4 border-t-red-600">
                    <CardContent className="p-6 md:p-8">
                        <div className="flex items-center gap-3 mb-6">
                            <div className="p-2 bg-red-100 rounded-lg">
                                <Building2 className="h-6 w-6 text-red-600" />
                            </div>
                            <h2 className="text-2xl font-bold text-gray-900">
                                {language === 'mr' ? 'संपर्क साधा' : language === 'hi' ? 'संपर्क करें' : 'Contact Us'}
                            </h2>
                        </div>
                        <div className="grid md:grid-cols-3 gap-6">
                            <div className="flex items-start gap-3">
                                <MapPin className="h-5 w-5 text-red-600 mt-1 flex-shrink-0" />
                                <div>
                                    <p className="font-semibold text-gray-900">
                                        {language === 'mr' ? 'मुख्य कार्यालय' : language === 'hi' ? 'प्रधान कार्यालय' : 'Head Office'}
                                    </p>
                                    <p className="text-gray-600 text-sm">
                                        {language === 'mr' ? 'पुणे, महाराष्ट्र, भारत' : language === 'hi' ? 'पुणे, महाराष्ट्र, भारत' : 'Pune, Maharashtra, India'}
                                    </p>
                                </div>
                            </div>
                            <div className="flex items-start gap-3">
                                <Phone className="h-5 w-5 text-red-600 mt-1 flex-shrink-0" />
                                <div>
                                    <p className="font-semibold text-gray-900">
                                        {language === 'mr' ? 'फोन' : language === 'hi' ? 'फ़ोन' : 'Phone'}
                                    </p>
                                    <p className="text-gray-600 text-sm">+91 70208 73300</p>
                                </div>
                            </div>
                            <div className="flex items-start gap-3">
                                <Mail className="h-5 w-5 text-red-600 mt-1 flex-shrink-0" />
                                <div>
                                    <p className="font-semibold text-gray-900">
                                        {language === 'mr' ? 'ईमेल' : language === 'hi' ? 'ईमेल' : 'Email'}
                                    </p>
                                    <p className="text-gray-600 text-sm">contact@starnews.in</p>
                                </div>
                            </div>
                        </div>
                    </CardContent>
                </Card>
            </section>
        </div>
    )
}

export default AboutUsPage
