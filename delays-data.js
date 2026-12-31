/**
 * DELAY RECORDS DATA
 * -------------------------------------------------------------------------
 * Ordered Newest -> Oldest.
 * You can add a new delay entry anywhere (top, middle, or bottom) —
 * index.html, sst.html, and science.html sort records automatically by date.
 *
 * Example entry:
 * {
 *     date: '17 December 2026',
 *     day: 'Thursday',
 *     subject: 'Maths',
 *     targetChapter: 'Ch 4: Another Peek Beyond the Point',
 *     days: 1,
 *     classHeld: 'sst', // use 'off' when class was absent/holiday
 *     reason: '...'
 * },
 */

const delayData = [
    {
        date: '26 December 2026',
        day: 'Saturday',
        subject: 'Maths',
        targetChapter: 'Ch 4: Another Peek Beyond the Point',
        days: 1,
        classHeld: 'off',
        reason: 'आपके भैया ने Phone करके बताया कि आपकी तबीयत ख़राब है। इस प्रकार यह  <strong>CHAPTER 4: Another Peek Beyond the Point</strong> का लगातार 4th Delay है और Total मिलाकर 10th Delay है।'
    },
    {
        date: '26 December 2026',
        day: 'Saturday',
        subject: 'sst',
        targetChapter: 'Ch 2: India and Her Neighbours',
        days: 1,
        classHeld: 'off',
        reason: 'आपके भैया ने Phone करके बताया कि आपकी तबीयत ख़राब है। इस प्रकार <strong>CHAPTER 2: India and Her Neighbours</strong> का 4th Delay हुआ।'
    },
    {
        date: '24 December 2026',
        day: 'Thursday',
        subject: 'Maths',
        targetChapter: 'Ch 4: Another Peek Beyond the Point',
        days: 1,
        classHeld: 'sst',
        reason: 'आपने बताया कि आप <mark>SCIENCE EXHIBITION</mark> से आने के बाद आप थके हुए थे और आपने आख़िरी Figure It Out का Homework नहीं किया। यह  <strong>CHAPTER 4: Another Peek Beyond the Point</strong> Another Peak का लगातार 3rd Delay है और Total मिलाकर 9th Delay है।'
    },
    {
        date: '23 December 2026',
        day: 'Wednesday',
        subject: 'Maths',
        targetChapter: 'Ch 4: Another Peek Beyond the Point',
        days: 1,
        classHeld: 'sst',
        reason: '<mark>Same Reason As 23 December 2026, Tuesday</mark>.👈Please read the reason here.'
    },
    {
        date: '22 December 2026',
        day: 'Tuesday',
        subject: 'Maths',
        targetChapter: 'Ch 4: Another Peek Beyond the Point',
        days: 1,
        classHeld: 'sst',
        reason: 'आप <mark>SCIENCE EXHIBITION</mark> के कारण Busy थे, और आपने आखिरी <mark>Figure it Out</mark> Complete नहीं किया, जिस कारण से <strong>CHAPTER 4: Another Peek Beyond the Point</strong> में एक दिन का Delay और हुआ, इस प्रकार यह <strong>Chapter 4</strong> का 8th Delay हुआ।'
    },
    {
        date: '19 December 2026',
        day: 'Saturday',
        subject: 'Maths',
        targetChapter: 'Ch 4: Another Peek Beyond the Point',
        days: 2,
        classHeld: 'sst',
        reason: 'आपने Saturday को आखिरी <mark>Figure it Out</mark> नहीं Solved किया Rough Copy में, जिसके कारण हम लोग उसके ऊपर और उसके Doubts के ऊपर Discussion नहीं कर पाए, जिसे हमे Saturday को करना था, जो अब Monday को हुआ, जिसके कारण <strong>CHAPTER 4: Another Peek Beyond the Point</strong> में दो दिनों का Delay और Add हुआ, <mark>Saturday & Sunday</mark>, कुल मिलाकर इस Chapter का 6th & 7th Delay हुआ।'
    },
    {
        date: '16 December 2026',
        day: 'Wednesday',
        subject: 'Maths',
        targetChapter: 'Ch 4: Another Peek Beyond the Point',
        days: 1,
        classHeld: 'sst',
        reason: 'आपने <mark>4.3 Decimal Division, Division with a Decimal Divisor, Does This Ever End?, A Magic Number: 142857, Dividend, Divisor, and Quotient</mark> Topics का H.W. नहीं बनाया, जिसके कारण <strong>CHAPTER 4: Another Peek Beyond the Point</strong> का कुल मिलाकर 5th Delay हुआ।'
    },
    {
        date: '12 December 2026',
        day: 'Saturday',
        subject: 'sst',
        targetChapter: 'Ch 2: India and Her Neighbours',
        days: 1,
        classHeld: 'off',
        reason: '<mark>Same Reason As 10 December 2026, Thursday</mark>.👈Please read the reason here.'
    },
    {
        date: '12 December 2026',
        day: 'Saturday',
        subject: 'Maths',
        targetChapter: 'Ch 4: Another Peek Beyond the Point',
        days: 1,
        classHeld: 'off',
        reason: '<mark>Same Reason As 10 December 2026, Thursday</mark>.👈Please read the reason here.'
    },
    {
        date: '11 December 2026',
        day: 'Friday',
        subject: 'sst',
        targetChapter: 'Ch 2: India and Her Neighbours',
        days: 1,
        classHeld: 'off',
        reason: '<mark>Same Reason As 10 December 2026, Thursday</mark>.👈Please read the reason here.'
    },
    {
        date: '11 December 2026',
        day: 'Friday',
        subject: 'Maths',
        targetChapter: 'Ch 4: Another Peek Beyond the Point',
        days: 1,
        classHeld: 'off',
        reason: '<mark>Same Reason As 10 December 2026, Thursday</mark>.👈Please read the reason here.'
    },
    {
        date: '10 December 2026',
        day: 'Thursday',
        subject: 'sst',
        targetChapter: 'Ch 2: India and Her Neighbours',
        days: 1,
        classHeld: 'off',
        reason: 'आपको <mark>Raipur</mark> में शादी (Wedding) Attend करने जाना पड़ा, जिस कारण आप Class नहीं कर पाए (Absent)। इस प्रकार यह <strong>CHAPTER 2: India and Her Neighbours</strong> का 1st Delay हुआ।'
    },
    {
        date: '10 December 2026',
        day: 'Thursday',
        subject: 'Maths',
        targetChapter: 'Ch 4: Another Peek Beyond the Point',
        days: 1,
        classHeld: 'off',
        reason: 'आपको <mark>Raipur</mark> में शादी (Wedding) Attend करने जाना पड़ा, जिस कारण आप Class नहीं कर पाए (Absent)। इस प्रकार यह <strong>CHAPTER 4: Another Peek Beyond the Point</strong> का कुल मिलाकर 2nd Delay हुआ।'
    },
    {
        date: '8 December 2026',
        day: 'Tuesday',
        subject: 'Maths',
        targetChapter: 'Ch 4: Another Peek Beyond the Point',
        days: 1,
        classHeld: 'sst',
        reason: 'आपने बताया <mark>Time नहीं था कल, रात को तो पूरा स्कूल का H.W. बनाए हैं, और अभी स्कूल से आए तो सर मैं दर्द हो रहा था, ऊपर से दुकान में भी बैठना था क्योंकि, भईया को Coaching जाना था, तो Time नहीं मिला।</mark>, यह <strong>CHAPTER 4: Another Peek Beyond the Point</strong> का 1st Delay है।'
    },
    {
        date: '2 December 2026',
        day: 'Wednesday',
        subject: 'Maths',
        targetChapter: 'Ch 3: Finding Common Ground',
        days: 1,
        classHeld: 'sst',
        reason: 'आपको गेट से चोट लग गया, Bleeding हुआ, और Chest Pain भी, जिसके कारण आपने H.W. नहीं बनाया, यह <strong>CHAPTER 3: Finding Common Ground</strong> लगातार 3rd ओर कुल मिलकर 11th Delay है।'
    },
    {
        date: '1 December 2026',
        day: 'Tuesday',
        subject: 'sst',
        targetChapter: 'Ch 4: Turning Tides: 11th and 12th Centuries',
        days: 1,
        classHeld: 'off',
        reason: 'आपकी Mother ने Call करके बताया कि अपने उनसे कहा है कि आपका गर्दन दर्द दे रहा है और आप Class नहीं कर पाओगे। इस प्रकार यह <strong>CHAPTER 4: Turning Tides: 11th and 12th Centuries</strong> का 1st Delay है।'
    },
    {
        date: '1 December 2026',
        day: 'Tuesday',
        subject: 'Maths',
        targetChapter: 'Ch 3: Finding Common Ground',
        days: 1,
        classHeld: 'off',
        reason: 'आपकी Mother ने Call करके बताया कि अपने उनसे कहा है कि आपका गर्दन दर्द दे रहा है और आप Class नहीं कर पाओगे। इस प्रकार यह <strong>CHAPTER 3: Finding Common Ground</strong> लगातार दूसरा ओर कुल मिलकर 10th Delay है।'
    },
    {
        date: '28 November 2026',
        day: 'Saturday',
        subject: 'Maths',
        targetChapter: 'Ch 3: Finding Common Ground',
        days: 1,
        classHeld: 'sci,sst',
        reason: 'स्वस्थ्य ख़राब होने के कारण आपने H.W.नहीं बनाया। और इस Date तक अब यह <strong>CHAPTER 3: Finding Common Ground</strong> का 9th Delay हो गया है।'
    },
    {
        date: '26 November 2026',
        day: 'Thursday',
        subject: 'Maths',
        targetChapter: 'Ch 3: Finding Common Ground',
        days: 1,
        classHeld: 'sci',
        reason: 'आपने बताया आपको दिन भर बहुत सारा काम था जिस कारण आपने H.W. नहीं बनाया। कुल मिलाकर यह <strong>CHAPTER 3: Finding Common Ground</strong> का 8th Delay है।'
    },
    {
        date: '21 November 2026',
        day: 'Saturday',
        subject: 'Maths',
        targetChapter: 'Ch 3: Finding Common Ground',
        days: 1,
        classHeld: 'sci',
        reason: '<mark>Same reason as 18 November 2026, Wednesday</mark>. स्वास्थ्य खराब होने के कारण आपने H.W. नहीं बनाया, यह <strong>CHAPTER 3: Finding Common Ground</strong> में लगातार 6th Delay है, और कुल मिलाकर इस Chapter का यह 7th Delay है।'
    },
    {
        date: '20 November 2026',
        day: 'Friday',
        subject: 'Maths',
        targetChapter: 'Ch 3: Finding Common Ground',
        days: 1,
        classHeld: 'sci',
        reason: 'आपने बताया कि आप School से आते वक्त भीगने And स्वास्थ्य खराब होने के कारण आपने H.W. नहीं बनाया, यह <strong>CHAPTER 3: Finding Common Ground</strong> में लगातार 5th Delay है, और कुल मिलाकर इस Chapter का यह चौ 6th Delay है।'
    },
    {
        date: '19 November 2026',
        day: 'Thursday',
        subject: 'Maths',
        targetChapter: 'Ch 3: Finding Common Ground',
        days: 1,
        classHeld: 'sci',
        reason: '<mark>Same reason as 18 November 2026, Wednesday</mark>. <strong>CHAPTER 3: Finding Common Ground</strong> में लगातार 4th Delay हुआ, और कुल मिलाकर इस Chapter का चौ 5th Delay।'
    },
    {
        date: '18 November 2026',
        day: 'Wednesday',
        subject: 'Maths',
        targetChapter: 'Ch 3: Finding Common Ground',
        days: 1,
        classHeld: 'sci',
        reason: 'आपने <mark>Fingure it Out</mark> को खुदसे बनाने का Try किये बगैर, मेरे द्वारा भेजे गए Notes को Copy-Paste कर लिया, जिसे Accept नहीं किया। और <strong>CHAPTER 3: Finding Common Ground</strong> में लगातार तीसरा Delay हुआ, और कुल मिलाकर इस Chapter का चौथा Delay दर्ज़ हुआ।'
    },
    {
        date: '17 November 2026',
        day: 'Tuesday',
        subject: 'Maths',
        targetChapter: 'Ch 3: Finding Common Ground',
        days: 1,
        classHeld: 'sci',
        reason: 'छठ के कारण ओर फिर छठ के बाद Health ठीक ना होने कारण, आपने 4 दिन के गैप में कोई भी H.W. नहीं किया। जिस कारण <strong>CHAPTER 3: Finding Common Ground</strong> में लगातार दूसरा Delay हुआ, और कुल मिलाकर इस Chapter का तीसरा Delay दर्ज़ हुआ।'
    },
    {
        date: '13 November 2026',
        day: 'Friday',
        subject: 'Maths',
        targetChapter: 'Ch 3: Finding Common Ground',
        days: 1,
        classHeld: 'sst, sci',
        reason: 'छठ के काम में व्यस्त होने के कारण आपने  H.W. नहीं बनाया। जिस करन <strong>CHAPTER 3: Finding Common Ground</strong> में एक और Delay हुआ।'
    },
    {
        date: '07 November 2026',
        day: 'Saturday',
        subject: 'Maths',
        targetChapter: 'Ch 3: Finding Common Ground',
        days: 1,
        classHeld: 'sst',
        reason: 'आपने कहा दिवाली के कारण घर और दुकान में काम होने के कारन H.W. नहीं बना पाए। जिस करन <strong>CHAPTER 3: Finding Common Ground</strong> में पहला Delay दर्ज हुआ।'
    },
    {
        date: '21 October 2026',
        day: 'Wednesday',
        subject: 'sst',
        targetChapter: 'Ch 3: Empires and Kingdoms: 6th to 10th Centuries',
        days: 1,
        classHeld: 'off',
        reason: 'Durga Visarjan या WhatsApp पर भेजे गए आपके Message <mark>Today I am busy, so I won’t be able to attend class today.</mark> के कारण, वजह जो भी रही हो, SST के <strong>CHAPTER 3: EMPIRES AND KINGDOMS: 6TH TO 10TH CENTURIES</strong> में पहला Delay दर्ज हुआ।'
    },
    {
        date: '21 October 2026',
        day: 'Wednesday',
        subject: 'Maths',
        targetChapter: 'Ch 2: OPERATIONS WITH INTEGERS',
        days: 1,
        classHeld: 'off',
        reason: 'मुझे नहीं पता आपने Absent क्यों किया, शायद Durga Visarjan के लिए। आपने WhatsApp पर Message किया: <mark>Today I am busy, so I won’t be able to attend class today.</mark> वजह जो भी रहा हो, इसके कारण MATH के <strong>CHAPTER 2: OPERATIONS WITH INTEGERS</strong> की Class लगातार चौथे दिन Delay हुआ है। इसमें वह शुरुआती 2 Days का Delay भी शामिल है, जिसके साथ Chapter शुरू हुआ था। इस तरह, अब तक Chapter 2 में कुल 5 Days का Delay हो चुका है।'
    },
    {
        date: '16 October 2026',
        day: 'Friday',
        subject: 'Maths',
        targetChapter: 'Ch 2: OPERATIONS WITH INTEGERS',
        days: 1,
        classHeld: 'sst',
        reason: 'Health खराब होने के कारण आपने H.W. नहीं किया, जिससे <strong>CHAPTER 2: OPERATIONS WITH INTEGERS</strong> में लगातार तीसरे दिन Delay हुआ। इसमें वह पहला दिन भी शामिल है, जब Chapter पहले से ही 2 Days के Delay के साथ शुरू हुआ था।'
    },
    {
        date: '15 October 2026',
        day: 'Thursday',
        subject: 'Maths',
        targetChapter: 'Ch 2: OPERATIONS WITH INTEGERS',
        days: 1,
        classHeld: 'sst',
        reason: 'आपके पास पिछली रात H.W. करने का समय था, लेकिन आपने नहीं किया। अगले दिन Health खराब होने के कारण भी H.W. नहीं किया, जिससे MATH के <strong>CHAPTER 2: OPERATIONS WITH INTEGERS</strong> में एक और Delay हुआ। इस Chapter में लगातार दूसरे दिन Delay हुआ है।'
    },
    {
        date: '14 October 2026',
        day: 'Wednesday',
        subject: 'Maths',
        targetChapter: 'Ch 2: OPERATIONS WITH INTEGERS',
        days: 2,
        classHeld: 'math, sst',
        reason: 'Previous Delay और Market जाने के कारण <mark>CHAPTER 1: GEOMETRIC TWINS</mark> Monday को Complete हुआ। Rule के अनुसार, Chapter Finish होने के बाद Revision और Other Subjects पर Focus करने के लिए 2 Days का Gap रखा जाता है। इस कारण <strong>CHAPTER 2: OPERATIONS WITH INTEGERS</strong> शुरू होने में 2 Days का Delay हुआ।'
    },
    {
        date: '10 October 2026',
        day: 'Saturday',
        subject: 'Maths',
        targetChapter: 'Ch 1: GEOMETRIC TWINS',
        days: 1,
        classHeld: 'off',
        reason: 'आप अपनी Mother के साथ Market गए थे, इसलिए Class Attend नहीं की। उस दिन आपको MATH का <strong>CHAPTER 1: GEOMETRIC TWINS</strong> पूरा करके दिखाना था, ताकि 2 दिन के Gap के बाद <mark>ᴄʜᴀᴘᴛᴇʀ 2: ᴏᴘᴇʀᴀᴛɪᴏɴꜱ ᴡɪᴛʜ ɪɴᴛᴇɢᴇʀꜱ</mark> शुरू किया जा सके। लेकिन आपने पढ़ाई के बजाय किसी और चीज़ को प्राथमिकता दी, जिससे <strong>CHAPTER 1: GEOMETRIC TWINS</strong> तय समय पर पूरा नहीं हुआ और MATH में एक दिन का अतिरिक्त Delay हुआ।'
    },
    {
        date: '10 October 2026',
        day: 'Saturday',
        subject: 'SST',
        targetChapter: 'Ch 1: The Story of Indian Farming',
        days: 1,
        classHeld: 'off',
        reason: 'आप अपनी Mother के साथ Market गए थे, इसलिए Class Attend नहीं कर पाए। इस कारण SST के <strong>CHAPTER 1: The Story of Indian Farming</strong> में एक दिन का अतिरिक्त Delay हुआ।'
    },
    {
        date: '6 October 2026',
        day: 'Tuesday',
        subject: 'Maths',
        targetChapter: 'Ch 1: GEOMETRIC TWINS',
        days: 1,
        classHeld: 'math',
        reason: '5 Oct को आप School नहीं गए और उससे पहले Sunday था। आपको केवल Rough Copy में H.W. Try करना था, लेकिन आपने वह भी नहीं किया। इससे <strong>CHAPTER 1: GEOMETRIC TWINS</strong> में 1 दिन का अतिरिक्त Delay हुआ। साथ ही, अब H.W. Check करने में Class का Extra Time भी लगेगा।'
    },
    {
        date: '3 October 2026',
        day: 'Saturday',
        subject: 'SST',
        targetChapter: 'Ch 1: The Story of Indian Farming',
        days: 1,
        classHeld: 'math',
        reason: 'Class का लगभग आधा समय SST के लिए निर्धारित था, लेकिन बार-बार Warn करने के बावजूद आपने Maths के उन Topics पर Focus किया, जिन्हें घर पर खुद Try करना था, यह कहते हुए कि <mark>MATH का syllabus बहुत है</mark>। इस कारण SST का पूरा समय बर्बाद हुआ और <strong>CHAPTER 1: The Story of Indian Farming</strong> में 1 दिन का Delay हुआ।'
    },
    {
        date: '3 October 2026',
        day: 'Saturday',
        subject: 'Maths',
        targetChapter: 'Ch 1: GEOMETRIC TWINS',
        days: 1,
        classHeld: 'math',
        reason: 'आपने सिर दर्द के कारण <strong>CHAPTER 1: GEOMETRIC TWINS</strong> का H.W. नहीं किया, जिससे MATH में एक दिन का Delay हुआ।'
    },
    {
        date: '26 September 2026',
        day: 'Saturday',
        subject: 'Science',
        targetChapter: 'Ch 8: Measurement of Time & Motion',
        days: 1,
        classHeld: 'off',
        reason: 'इसी कारण English के साथ-साथ Science का <strong>CHAPTER 8: Measurement of Time & Motion</strong> भी Miss हो गया, जिससे Chapter शुरू होने में 1 दिन का Delay हुआ।'
    },
    {
        date: '26 September 2026',
        day: 'Saturday',
        subject: 'English',
        targetChapter: 'Ch 11: Lazy Mama',
        days: 1,
        classHeld: 'off',
        reason: 'आप Saturday को Hospital गए थे, इसलिए Class Attend नहीं कर पाए। इस कारण English का New Chapter <strong>(Chapter 11: Lazy Mama)</strong> Saturday के बजाय Monday को शुरू हुआ, जिससे Chapter 11 की शुरुआत एक दिन के Delay के साथ हुई।'
    }
];
