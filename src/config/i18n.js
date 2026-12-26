/**
 * Bangla / English strings for Mogdo Track.
 *
 * Bangla is the default UI language; English is one toggle away. `t()` falls back to
 * English, then to the key itself, so a missing string never breaks the HUD.
 */
const STRINGS = {
  en: {
    'start.tagline': 'A free browser driving sandbox by Soriful Islam Mogdo / Mogdo Studio, built with Three.js and the Kenney asset kits.',
    'start.modeTitle': 'Game mode',
    'start.modeCity': 'City Circuit',
    'start.modeCityDesc': 'Street race through a generated downtown',
    'start.modeCountry': 'Country Track',
    'start.modeCountryDesc': 'Open circuit with woods and rolling hills',
    'start.modeFreeroam': 'Free Roam',
    'start.modeFreeroamDesc': 'No track, no timer — just drive the city',
    'start.playTitle': 'Play style',
    'start.playFree': 'Free drive',
    'start.playFreeDesc': 'Drive freely, race laps or roam',
    'start.playRoute': 'Stop-to-stop bus',
    'start.playRouteDesc': 'Pick up passengers, earn fare (৳)',
    'start.vehicleTitle': 'Vehicle',
    'start.seats': 'Seats',
    'start.ready': 'Press Enter or hit Start to load the track.',
    'start.start': 'Start',
    'start.loading': 'Loading models…',
    'start.loadingCount': 'Loading models… {done}/{total}',
    'start.buildingTrack': 'Building the track…',
    'start.buildingCity': 'Building the city…',
    'start.starting': 'Starting…',
    'start.loadError': 'Some files did not load: {files}. Check your connection and press Start again.',
    'start.bestFare': 'Best fare: ৳{fare}',
    'start.bestDistance': 'Best distance: {km} km',

    'klass.Street': 'Street', 'klass.Sport': 'Sport', 'klass.Racing': 'Racing', 'klass.Kart': 'Kart',
    'klass.Emergency': 'Emergency', 'klass.Off-road': 'Off-road', 'klass.Utility': 'Utility',
    'klass.Novelty': 'Novelty', 'klass.Bus': 'Bus / Coach',

    'hud.lap': 'Lap', 'hud.time': 'Time', 'hud.best': 'Best', 'hud.status': 'Status',
    'hud.distance': 'Distance', 'hud.elapsed': 'Elapsed', 'hud.top': 'Top', 'hud.mode': 'Mode',
    'hud.free': 'FREE', 'hud.ok': 'OK', 'hud.cut': 'CUT',
    'hud.nextStop': 'Next stop', 'hud.passengers': 'Passengers', 'hud.fare': 'Fare', 'hud.damage': 'Damage', 'hud.stops': 'Stops',
    'hud.routeRun': 'RUN', 'hud.routeWait': 'WAIT', 'hud.routeDone': 'DONE',
    'hud.fpsButton': 'FPS',
    'hud.standings': 'Standings',
    'standings.you': 'You',

    'chip.cam': 'CAM', 'chip.auto': 'AUTO P', 'chip.rivals': 'AI O', 'chip.ghost': 'GHOST G', 'chip.ghostOff': 'GHOST —',
    'chip.map': 'MAP M', 'chip.line': 'LINE R', 'chip.lightsOn': 'LIGHTS L', 'chip.lightsOff': 'LIGHTS —',
    'chip.presetDay': 'DAY N', 'chip.presetEvening': 'EVENING N', 'chip.presetNight': 'NIGHT N', 'chip.presetLoad': 'LOAD-SHED N',
    'chip.soundOn': 'SOUND', 'chip.soundOff': 'MUTED X', 'chip.tune': 'TUNE T', 'chip.lowEnd': 'LOW-END', 'chip.route': 'BUS ROUTE',
    'chip.rainOn': 'RAIN Y', 'chip.rainOff': 'RAIN —',
    'cam.chase': 'CHASE', 'cam.hood': 'HOOD', 'cam.orbit': 'ORBIT',

    'help.title': 'Mogdo Track · Controls',
    'help.drive': 'Drive (WASD / arrows)', 'help.handbrake': 'Handbrake',
    'help.horn': 'Horn (twice for double horn)', 'help.camera': 'Camera: chase / hood / orbit',
    'help.autopilot': 'Autopilot', 'help.rivals': 'AI traffic', 'help.ghost': 'Best-lap ghost',
    'help.minimap': 'Minimap / racing line', 'help.lights': 'Headlights / lighting preset',
    'help.tuning': 'Tuning / waypoint debug', 'help.perf': 'Performance + error log',
    'help.rain': 'Rain weather on / off',
    'help.help': 'This help', 'help.mute': 'Mute audio', 'help.settings': 'Settings',
    'help.reset': 'Unstuck: put the vehicle back on the lane',
    'help.touch': 'On a phone, use the on-screen steering pad and pedals.',

    'touch.gas': 'Gas', 'touch.brake': 'Brake', 'touch.reverse': 'Reverse', 'touch.handbrake': 'Handbrake',
    'touch.horn': 'Horn', 'touch.camera': 'Camera', 'touch.unstuck': 'Unstuck',

    'lighting.auto': 'Auto', 'lighting.day': 'Day', 'lighting.evening': 'Evening',
    'lighting.night': 'Night', 'lighting.loadshedding': 'Load-shedding',

    'toast.freeRoam': 'Free roam — press H to hide the controls',
    'toast.goodLuck': 'Good luck — press H to hide the controls',
    'toast.routeStart': 'Stop-to-stop route started. Stop at each stop to pick up passengers.',
    'toast.controlsHint': 'WASD or arrow keys to drive. E horn, Q settings, H help.',
    'toast.touchHint': 'Use the steering pad and pedals to drive.',
    'toast.backOnRoad': 'Back on the road',
    'toast.backOnTrack': 'Back on track — lap invalidated',
    'toast.lapInvalidCut': 'Lap invalid (cut the track)',
    'toast.lapInvalidMissed': 'Lap invalid (missed a checkpoint)',
    'toast.newBestLap': 'New best lap  {time}',
    'toast.lapDone': 'Lap {lap}  {time}',
    'toast.hornHint': 'Horn: press E or the horn button. Press twice for double horn.',
    'toast.muted': 'Sound muted', 'toast.unmuted': 'Sound on',
    'toast.langSwitched': 'Language: English',
    'toast.routeBoard': '{count} passengers boarded · +৳{fare}',
    'toast.routeAlight': '{count} passengers got off',
    'toast.routeFull': 'Vehicle is full — no more passengers fit',
    'toast.routePenalty': 'Crash! Penalty ৳{amount}, damage {damage}%',
    'toast.routeNext': 'Next stop: {name} ({dist} m)',
    'toast.routeStopEmpty': 'Nobody is waiting at {name}',
    'toast.routeComplete': 'Route complete!',
    'toast.newRecordFare': 'New best fare: ৳{fare}',
    'toast.newRecordDistance': 'New best distance: {km} km',
    'toast.newRecordTime': 'New best route time: {time}',
    'toast.newRecordSpeed': 'New top speed: {speed} km/h',
    'toast.recordsCleared': 'Mogdo Track records cleared. Old saves are untouched.',
    'toast.settingsReset': 'Mogdo Track settings reset. Old saves are untouched.',
    'toast.lighting': 'Lighting: {name}',
    'toast.lowEndOn': 'Low-end mode on: fewer shadows, less traffic, DPR 1.5',
    'toast.lowEndOff': 'Low-end mode off',
    'toast.tripSaved': 'Trip saved to records.',
    'toast.rainOn': 'Rain started — the road is wet', 'toast.rainOff': 'Rain stopped — the road is dry',
    'toast.coin': 'Coin! +{points}',
    'toast.lapPoints': 'Lap {lap} complete · +{points} points',
    'toast.raceWin': 'Race win! +{points} bonus points',
    'hud.coins': 'Coins', 'hud.points': 'Points',

    'summary.title': 'Trip summary', 'summary.fare': 'Fare earned', 'summary.time': 'Trip time',
    'summary.distance': 'Distance', 'summary.passengers': 'Passengers carried', 'summary.damage': 'Damage',
    'summary.stops': 'Stops served', 'summary.bestFare': 'Best fare', 'summary.bestDistance': 'Best distance',
    'summary.record': 'New record!', 'summary.replay': 'Drive again', 'summary.menu': 'Main menu', 'summary.close': 'Close',

    'set.title': 'Settings', 'set.close': 'Close', 'set.language': 'Language', 'set.bangla': 'বাংলা (Bangla)', 'set.english': 'English',
    'set.sound': 'Sound', 'set.mute': 'Mute all audio', 'set.volume': 'Volume', 'set.vibration': 'Vibration on touch',
    'set.lighting': 'Lighting', 'set.weather': 'Weather', 'set.clear': 'Clear', 'set.rain': 'Rain',
    'set.traffic': 'AI traffic density', 'set.quality': 'Graphics quality',
    'set.touch': 'Touch controls', 'set.records': 'Records', 'set.bestFare': 'Best fare', 'set.bestDistance': 'Best distance',
    'set.bestTime': 'Best route time', 'set.topSpeed': 'Top speed', 'set.actions': 'Actions',
    'set.points': 'Total points', 'set.coins': 'Coins collected', 'set.laps': 'Laps', 'set.wins': 'Race wins',
    'set.endTrip': 'End trip and show summary', 'set.resetRecords': 'Clear Mogdo Track records',
    'set.resetSettings': 'Reset Mogdo Track settings', 'set.confirm': 'Press again to confirm',
    'set.menu': 'Back to main menu', 'set.note': 'Only mogdotrack.* data changes. Old racetrack.* saves stay safe.',
    'set.on': 'On', 'set.off': 'Off', 'set.auto': 'Auto', 'set.low': 'Low', 'set.medium': 'Medium', 'set.high': 'High',
    'set.qualityLow': 'Low-end', 'set.qualityHigh': 'High',

    'stop.shahbag': 'Shahbag', 'stop.motijheel': 'Motijheel', 'stop.farmgate': 'Farmgate',
    'stop.sayedabad': 'Sayedabad', 'stop.gulistan': 'Gulistan', 'stop.dhanmondi': 'Dhanmondi',
  },
  bn: {
    'start.tagline': 'ব্রাউজারেই খেলুন — ফ্রি ড্রাইভিং স্যান্ডবক্স। Soriful Islam Mogdo / Mogdo Studio তৈরি করেছে, Three.js ও Kenney অ্যাসেট ব্যবহার করে।',
    'start.modeTitle': 'গেম মোড',
    'start.modeCity': 'সিটি সার্কিট',
    'start.modeCityDesc': 'শহরের রাস্তায় সার্কিট রেস',
    'start.modeCountry': 'কান্ট্রি ট্র্যাক',
    'start.modeCountryDesc': 'গাছপালা আর পাহাড়ে ঘেরা ট্র্যাক',
    'start.modeFreeroam': 'ফ্রি রোড',
    'start.modeFreeroamDesc': 'ট্র্যাক নেই, টাইমার নেই — শহরে ঘুরুন',
    'start.playTitle': 'খেলার ধরন',
    'start.playFree': 'ফ্রি ড্রাইভ',
    'start.playFreeDesc': 'ঘুরুন, ল্যাপ দিন বা রেস করুন',
    'start.playRoute': 'স্টপ-টু-স্টপ বাস',
    'start.playRouteDesc': 'যাত্রী তুলুন, ভাড়া (৳) আয় করুন',
    'start.vehicleTitle': 'গাড়ি',
    'start.seats': 'আসন',
    'start.ready': 'Enter চাপুন বা শুরু করুন চাপুন।',
    'start.start': 'শুরু করুন',
    'start.loading': 'মডেল লোড হচ্ছে…',
    'start.loadingCount': 'মডেল লোড হচ্ছে… {done}/{total}',
    'start.buildingTrack': 'ট্র্যাক তৈরি হচ্ছে…',
    'start.buildingCity': 'শহর তৈরি হচ্ছে…',
    'start.starting': 'শুরু হচ্ছে…',
    'start.loadError': 'কিছু ফাইল লোড হয়নি: {files}। ইন্টারনেট দেখুন, তারপর আবার শুরু করুন চাপুন।',
    'start.bestFare': 'সেরা ভাড়া: ৳{fare}',
    'start.bestDistance': 'সেরা দূরত্ব: {km} কিমি',

    'klass.Street': 'স্ট্রিট', 'klass.Sport': 'স্পোর্ট', 'klass.Racing': 'রেসিং', 'klass.Kart': 'কার্ট',
    'klass.Emergency': 'ইমার্জেন্সি', 'klass.Off-road': 'অফ-রোড', 'klass.Utility': 'ইউটিলিটি',
    'klass.Novelty': 'নভেলটি', 'klass.Bus': 'বাস / কোচ',

    'hud.lap': 'ল্যাপ', 'hud.time': 'সময়', 'hud.best': 'সেরা', 'hud.status': 'অবস্থা',
    'hud.distance': 'দূরত্ব', 'hud.elapsed': 'সময়', 'hud.top': 'সর্বোচ্চ', 'hud.mode': 'মোড',
    'hud.free': 'ফ্রি', 'hud.ok': 'ঠিক', 'hud.cut': 'কাট',
    'hud.nextStop': 'পরের স্টপ', 'hud.passengers': 'যাত্রী', 'hud.fare': 'ভাড়া', 'hud.damage': 'ক্ষতি', 'hud.stops': 'স্টপ',
    'hud.routeRun': 'চলছে', 'hud.routeWait': 'বিরতি', 'hud.routeDone': 'শেষ',
    'hud.fpsButton': 'এফপিএস',
    'hud.standings': 'অবস্থান',
    'standings.you': 'আপনি',

    'chip.cam': 'ক্যামেরা', 'chip.auto': 'অটো P', 'chip.rivals': 'ট্রাফিক O', 'chip.ghost': 'ঘোস্ট G', 'chip.ghostOff': 'ঘোস্ট —',
    'chip.map': 'ম্যাপ M', 'chip.line': 'লাইন R', 'chip.lightsOn': 'লাইট L', 'chip.lightsOff': 'লাইট —',
    'chip.presetDay': 'দিন N', 'chip.presetEvening': 'সন্ধ্যা N', 'chip.presetNight': 'রাত N', 'chip.presetLoad': 'লোডশেডিং N',
    'chip.soundOn': 'সাউন্ড', 'chip.soundOff': 'মিউট X', 'chip.tune': 'টিউন T', 'chip.lowEnd': 'লো-এন্ড', 'chip.route': 'বাস রুট',
    'chip.rainOn': 'বৃষ্টি Y', 'chip.rainOff': 'বৃষ্টি —',
    'cam.chase': 'চেজ', 'cam.hood': 'হুড', 'cam.orbit': 'অরবিট',

    'help.title': 'Mogdo Track · নিয়ন্ত্রণ',
    'help.drive': 'চালান (WASD / তীর চিহ্ন)', 'help.handbrake': 'হ্যান্ডব্রেক',
    'help.horn': 'হর্ন (দুইবার চাপলে ডাবল হর্ন)', 'help.camera': 'ক্যামেরা: চেজ / হুড / অরবিট',
    'help.autopilot': 'অটোপাইলট', 'help.rivals': 'এআই ট্রাফিক', 'help.ghost': 'সেরা ল্যাপের ঘোস্ট',
    'help.minimap': 'মিনিম্যাপ / রেসিং লাইন', 'help.lights': 'হেডলাইট / লাইটিং প্রিসেট',
    'help.tuning': 'টিউনিং / ওয়েপয়েন্ট ডিবাগ', 'help.perf': 'পারফরম্যান্স + এরর লগ',
    'help.rain': 'বৃষ্টি চালু / বন্ধ',
    'help.help': 'এই সাহায্য', 'help.mute': 'সাউন্ড মিউট', 'help.settings': 'সেটিংস',
    'help.reset': 'আটকে গেলে লেনে ফেরান',
    'help.touch': 'ফোনে স্ক্রিনের স্টিয়ারিং প্যাড ও প্যাডেল ব্যবহার করুন।',

    'touch.gas': 'গ্যাস', 'touch.brake': 'ব্রেক', 'touch.reverse': 'রিভার্স', 'touch.handbrake': 'হ্যান্ডব্রেক',
    'touch.horn': 'হর্ন', 'touch.camera': 'ক্যামেরা', 'touch.unstuck': 'উদ্ধার',

    'lighting.auto': 'অটো', 'lighting.day': 'দিন', 'lighting.evening': 'সন্ধ্যা',
    'lighting.night': 'রাত', 'lighting.loadshedding': 'লোডশেডিং',

    'toast.freeRoam': 'ফ্রি রোড — কন্ট্রোল লুকাতে H চাপুন',
    'toast.goodLuck': 'শুভকামনা — কন্ট্রোল লুকাতে H চাপুন',
    'toast.routeStart': 'স্টপ-টু-স্টপ রুট শুরু! প্রতিটি স্টপে থামিয়ে যাত্রী তুলুন।',
    'toast.controlsHint': 'WASD বা তীর চিহ্ন দিয়ে চালান। হর্ন E, সেটিংস Q, সাহায্য H।',
    'toast.touchHint': 'স্টিয়ারিং প্যাড ও প্যাডেল দিয়ে চালান।',
    'toast.backOnRoad': 'আবার রাস্তায় ফিরলেন',
    'toast.backOnTrack': 'ট্র্যাকে ফিরলেন — ল্যাপ বাতিল',
    'toast.lapInvalidCut': 'ল্যাপ বাতিল (ট্র্যাক কাটা হয়েছে)',
    'toast.lapInvalidMissed': 'ল্যাপ বাতিল (চেকপয়েন্ট মিস)',
    'toast.newBestLap': 'নতুন সেরা ল্যাপ  {time}',
    'toast.lapDone': 'ল্যাপ {lap}  {time}',
    'toast.hornHint': 'হর্ন: E বা হর্ন বোতাম চাপুন। দুইবার চাপলে ডাবল হর্ন।',
    'toast.muted': 'সাউন্ড বন্ধ', 'toast.unmuted': 'সাউন্ড চালু',
    'toast.langSwitched': 'ভাষা: বাংলা',
    'toast.routeBoard': '{count} যাত্রী উঠল · +৳{fare}',
    'toast.routeAlight': '{count} যাত্রী নামল',
    'toast.routeFull': 'গাড়ি ভর্তি — আর যাত্রী তোলা যাচ্ছে না',
    'toast.routePenalty': 'ধাক্কা! জরিমানা ৳{amount}, ক্ষতি {damage}%',
    'toast.routeNext': 'পরের স্টপ: {name} ({dist} মি)',
    'toast.routeStopEmpty': '{name}-এ কেউ অপেক্ষা করছে না',
    'toast.routeComplete': 'রুট সম্পন্ন!',
    'toast.newRecordFare': 'নতুন সেরা ভাড়া: ৳{fare}',
    'toast.newRecordDistance': 'নতুন সেরা দূরত্ব: {km} কিমি',
    'toast.newRecordTime': 'নতুন সেরা রুট সময়: {time}',
    'toast.newRecordSpeed': 'নতুন সর্বোচ্চ গতি: {speed} কিমি/ঘণ্টা',
    'toast.recordsCleared': 'Mogdo Track রেকর্ড মুছে গেছে। পুরোনো সেভ অক্ষত আছে।',
    'toast.settingsReset': 'Mogdo Track সেটিংস রিসেট হয়েছে। পুরোনো সেভ অক্ষত আছে।',
    'toast.lighting': 'লাইটিং: {name}',
    'toast.lowEndOn': 'লো-এন্ড মোড চালু: শ্যাডো ও ট্রাফিক কম, DPR ১.৫',
    'toast.lowEndOff': 'লো-এন্ড মোড বন্ধ',
    'toast.tripSaved': 'ট্রিপ রেকর্ডে সেভ হয়েছে।',
    'toast.rainOn': 'বৃষ্টি শুরু — রাস্তা ভেজা', 'toast.rainOff': 'বৃষ্টি থামল — রাস্তা শুকনো',
    'toast.coin': 'কয়েন! +{points}',
    'toast.lapPoints': 'ল্যাপ {lap} সম্পন্ন · +{points} পয়েন্ট',
    'toast.raceWin': 'রেস জয়! +{points} বোনাস পয়েন্ট',
    'hud.coins': 'কয়েন', 'hud.points': 'পয়েন্ট',

    'summary.title': 'ট্রিপের সারসংক্ষেপ', 'summary.fare': 'মোট ভাড়া', 'summary.time': 'সময়',
    'summary.distance': 'দূরত্ব', 'summary.passengers': 'মোট যাত্রী', 'summary.damage': 'ক্ষতি',
    'summary.stops': 'স্টপ পরিবেশন', 'summary.bestFare': 'সেরা ভাড়া', 'summary.bestDistance': 'সেরা দূরত্ব',
    'summary.record': 'নতুন রেকর্ড!', 'summary.replay': 'আবার চালান', 'summary.menu': 'মূল মেনু', 'summary.close': 'বন্ধ করুন',

    'set.title': 'সেটিংস', 'set.close': 'বন্ধ করুন', 'set.language': 'ভাষা', 'set.bangla': 'বাংলা', 'set.english': 'English',
    'set.sound': 'সাউন্ড', 'set.mute': 'সব সাউন্ড বন্ধ', 'set.volume': 'ভলিউম', 'set.vibration': 'ফোনে ভাইব্রেশন',
    'set.lighting': 'লাইটিং', 'set.weather': 'আবহাওয়া', 'set.clear': 'পরিষ্কার', 'set.rain': 'বৃষ্টি',
    'set.traffic': 'ট্রাফিক ঘনত্ব', 'set.quality': 'গ্রাফিক্স কোয়ালিটি',
    'set.touch': 'টাচ কন্ট্রোল', 'set.records': 'রেকর্ড', 'set.bestFare': 'সেরা ভাড়া', 'set.bestDistance': 'সেরা দূরত্ব',
    'set.bestTime': 'সেরা রুট সময়', 'set.topSpeed': 'সর্বোচ্চ গতি', 'set.actions': 'কাজ',
    'set.points': 'মোট পয়েন্ট', 'set.coins': 'সংগৃহীত কয়েন', 'set.laps': 'ল্যাপ', 'set.wins': 'রেস জয়',
    'set.endTrip': 'ট্রিপ শেষ করে সারসংক্ষেপ দেখুন', 'set.resetRecords': 'Mogdo Track রেকর্ড মুছুন',
    'set.resetSettings': 'Mogdo Track সেটিংস রিসেট', 'set.confirm': 'নিশ্চিত করতে আবার চাপুন',
    'set.menu': 'মূল মেনুতে ফিরুন', 'set.note': 'শুধু mogdotrack.* ডেটা বদলায়। পুরোনো racetrack.* সেভ অক্ষত থাকে।',
    'set.on': 'চালু', 'set.off': 'বন্ধ', 'set.auto': 'অটো', 'set.low': 'কম', 'set.medium': 'মাঝারি', 'set.high': 'বেশি',
    'set.qualityLow': 'লো-এন্ড', 'set.qualityHigh': 'হাই',

    'stop.shahbag': 'শাহবাগ', 'stop.motijheel': 'মতিঝিল', 'stop.farmgate': 'ফার্মগেট',
    'stop.sayedabad': 'সায়েদাবাদ', 'stop.gulistan': 'গুলিস্তান', 'stop.dhanmondi': 'ধানমন্ডি',
  },
};

let current = 'bn';

export function setLanguage(lang) {
  current = STRINGS[lang] ? lang : 'en';
  if (typeof document !== 'undefined') document.documentElement.lang = current;
}

export function getLanguage() {
  return current;
}

export function t(key, vars) {
  const table = STRINGS[current] ?? STRINGS.en;
  let text = table[key] ?? STRINGS.en[key] ?? key;
  if (vars) {
    text = text.replace(/\{(\w+)\}/g, (_, name) => (vars[name] === undefined ? '' : String(vars[name])));
  }
  return text;
}

/** Translates every `data-i18n` / `data-i18n-aria` / `data-i18n-title` node in `root`. */
export function applyI18n(root = document) {
  root.querySelectorAll('[data-i18n]').forEach((el) => { el.textContent = t(el.dataset.i18n); });
  root.querySelectorAll('[data-i18n-aria]').forEach((el) => { el.setAttribute('aria-label', t(el.dataset.i18nAria)); });
  root.querySelectorAll('[data-i18n-title]').forEach((el) => { el.setAttribute('title', t(el.dataset.i18nTitle)); });
}
