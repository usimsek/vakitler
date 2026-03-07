import React, { useState, useEffect, useMemo } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  MapPin, 
  Compass, 
  Clock, 
  ChevronDown, 
  Loader2, 
  Moon, 
  Sun, 
  Sunrise, 
  Sunset,
  Navigation,
  RefreshCw,
  Settings,
  Bell,
  BellOff,
  CheckCircle2
} from 'lucide-react';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { TURKISH_CITIES, type PrayerTimes, type ReminderConfig, DEFAULT_REMINDERS } from './constants';
import { fetchPrayerTimes, getNextPrayerWithDate } from './services/prayerService';

function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

const PRAYER_ICONS: Record<string, React.ReactNode> = {
  "Fajr": <Sunrise className="w-5 h-5" />,
  "Sunrise": <Sun className="w-5 h-5" />,
  "Dhuhr": <Sun className="w-5 h-5" />,
  "Asr": <Sun className="w-5 h-5" />,
  "Maghrib": <Sunset className="w-5 h-5" />,
  "Isha": <Moon className="w-5 h-5" />,
};

const PRAYER_LABELS: Record<string, string> = {
  "Fajr": "İmsak",
  "Sunrise": "Güneş",
  "Dhuhr": "Öğle",
  "Asr": "İkindi",
  "Maghrib": "Akşam",
  "Isha": "Yatsı",
};

export default function App() {
  const [city, setCity] = useState(() => localStorage.getItem('selectedCity') || "İstanbul");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<{ timings: PrayerTimes; date: any; meta: any } | null>(null);
  const [showCitySelector, setShowCitySelector] = useState(false);
  const [activeTab, setActiveTab] = useState<'vakitler' | 'kible' | 'ayarlar'>('vakitler');
  const [qiblaDirection, setQiblaDirection] = useState<number | null>(null);
  const [deviceHeading, setDeviceHeading] = useState<number>(0);
  const [countdown, setCountdown] = useState<string>("");
  
  // Reminder Settings
  const [reminders, setReminders] = useState<ReminderConfig>(() => {
    const saved = localStorage.getItem('reminderSettings');
    return saved ? JSON.parse(saved) : DEFAULT_REMINDERS;
  });

  const [notificationPermission, setNotificationPermission] = useState<NotificationPermission>('default');

  useEffect(() => {
    localStorage.setItem('selectedCity', city);
    loadData();
  }, [city]);

  useEffect(() => {
    localStorage.setItem('reminderSettings', JSON.stringify(reminders));
  }, [reminders]);

  useEffect(() => {
    if ('Notification' in window) {
      setNotificationPermission(Notification.permission);
    }
  }, []);

  const requestNotificationPermission = async () => {
    if ('Notification' in window) {
      const permission = await Notification.requestPermission();
      setNotificationPermission(permission);
    }
  };

  // Notification Check Loop
  useEffect(() => {
    if (!data || notificationPermission !== 'granted') return;

    const checkReminders = () => {
      const now = new Date();
      const currentMinutes = now.getHours() * 60 + now.getMinutes();

      Object.entries(reminders).forEach(([key, value]) => {
        const config = value as any;
        if (!config.enabled) return;

        const prayerTimeStr = data.timings[key as keyof PrayerTimes];
        if (!prayerTimeStr) return;

        const [hours, minutes] = prayerTimeStr.split(':').map(Number);
        const prayerMinutes = hours * 60 + minutes;
        const reminderMinutes = prayerMinutes - config.minutesBefore;

        // Check if it's exactly the reminder time (within the current minute)
        if (currentMinutes === reminderMinutes && now.getSeconds() === 0) {
          new Notification(`${PRAYER_LABELS[key]} Vakti Yaklaşıyor`, {
            body: `${config.minutesBefore} dakika sonra ${PRAYER_LABELS[key]} vakti girecek.`,
            icon: '/favicon.ico'
          });
        }
      });
    };

    const interval = setInterval(checkReminders, 1000);
    return () => clearInterval(interval);
  }, [data, reminders, notificationPermission]);

  const loadData = async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await fetchPrayerTimes(city);
      setData(result);
      
      // For Qibla, we use the coordinates from the API response
      const { latitude, longitude } = result.meta;
      const qiblaRes = await fetch(`https://api.aladhan.com/v1/qibla/${latitude}/${longitude}`);
      const qiblaData = await qiblaRes.json();
      setQiblaDirection(qiblaData.data.direction);
    } catch (err) {
      setError("Veriler yüklenirken bir hata oluştu.");
    } finally {
      setLoading(false);
    }
  };

  // Device orientation for compass
  useEffect(() => {
    const handleOrientation = (e: any) => {
      if (e.webkitCompassHeading) {
        setDeviceHeading(e.webkitCompassHeading);
      } else if (e.alpha !== null) {
        setDeviceHeading(360 - e.alpha);
      }
    };

    if (activeTab === 'kible') {
      window.addEventListener('deviceorientation', handleOrientation, true);
    }
    return () => window.removeEventListener('deviceorientation', handleOrientation);
  }, [activeTab]);

  const nextPrayer = useMemo(() => {
    if (!data) return null;
    return getNextPrayerWithDate(data.timings);
  }, [data]);

  // Countdown effect
  useEffect(() => {
    if (!nextPrayer) return;

    const updateCountdown = () => {
      const now = new Date();
      const diff = nextPrayer.date.getTime() - now.getTime();

      if (diff <= 0) {
        setCountdown("00:00:00");
        // Reload data if prayer time passed
        loadData();
        return;
      }

      const hours = Math.floor(diff / (1000 * 60 * 60));
      const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
      const seconds = Math.floor((diff % (1000 * 60)) / 1000);

      const pad = (n: number) => n.toString().padStart(2, '0');
      setCountdown(`${pad(hours)}:${pad(minutes)}:${pad(seconds)}`);
    };

    updateCountdown();
    const interval = setInterval(updateCountdown, 1000);
    return () => clearInterval(interval);
  }, [nextPrayer]);

  const prayerList = useMemo(() => {
    if (!data) return [];
    return ["Fajr", "Sunrise", "Dhuhr", "Asr", "Maghrib", "Isha"].map(key => ({
      key,
      label: PRAYER_LABELS[key],
      time: data.timings[key as keyof PrayerTimes],
      icon: PRAYER_ICONS[key]
    }));
  }, [data]);

  if (loading && !data) {
    return (
      <div className="flex flex-col items-center justify-center min-h-screen bg-stone-50">
        <Loader2 className="w-10 h-10 text-emerald-600 animate-spin mb-4" />
        <p className="text-stone-500 font-medium">Vakitler yükleniyor...</p>
      </div>
    );
  }

  return (
    <div className="max-w-md mx-auto min-h-screen bg-stone-50 flex flex-col relative overflow-hidden">
      {/* Header */}
      <header className="p-6 pb-4 flex items-center justify-between sticky top-0 bg-stone-50/80 backdrop-blur-md z-20">
        <div className="flex flex-col">
          <h1 className="text-2xl font-bold text-stone-900">Vakit & Kıble</h1>
          <button 
            onClick={() => setShowCitySelector(true)}
            className="flex items-center gap-1 text-emerald-600 font-semibold mt-1 hover:opacity-80 transition-opacity"
          >
            <MapPin className="w-4 h-4" />
            {city}
            <ChevronDown className="w-4 h-4" />
          </button>
        </div>
        <button 
          onClick={loadData}
          className="p-2 rounded-full hover:bg-stone-200 transition-colors"
        >
          <RefreshCw className={cn("w-5 h-5 text-stone-500", loading && "animate-spin")} />
        </button>
      </header>

      <main className="flex-1 p-6 pt-0">
        {/* Next Prayer Card */}
        <AnimatePresence mode="wait">
          {activeTab === 'vakitler' ? (
            <motion.div
              key="vakitler"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              className="space-y-6"
            >
              {nextPrayer && (
                <div className="bg-emerald-600 rounded-3xl p-8 text-white shadow-xl shadow-emerald-900/10 relative overflow-hidden">
                  <div className="relative z-10">
                    <p className="text-emerald-100 font-medium uppercase tracking-wider text-sm mb-1">Sıradaki Vakit</p>
                    <h2 className="text-4xl font-bold mb-2">{nextPrayer.name}</h2>
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="text-5xl font-black tracking-tighter">{nextPrayer.time}</span>
                      <div className="flex flex-col items-end">
                        <span className="text-[10px] font-bold uppercase tracking-widest text-emerald-200">Kalan Süre</span>
                        <span className="text-2xl font-mono font-bold tabular-nums">{countdown}</span>
                      </div>
                    </div>
                  </div>
                  <div className="absolute -right-8 -bottom-8 opacity-10">
                    <Clock className="w-48 h-48" />
                  </div>
                </div>
              )}

              {/* Prayer List */}
              <div className="grid gap-3">
                {prayerList.map((prayer) => {
                  const isNext = nextPrayer?.name === prayer.label;
                  return (
                    <div 
                      key={prayer.key}
                      className={cn(
                        "flex items-center justify-between p-5 rounded-2xl transition-all",
                        isNext ? "bg-white shadow-md ring-1 ring-emerald-100" : "bg-white/50 border border-stone-200"
                      )}
                    >
                      <div className="flex items-center gap-4">
                        <div className={cn(
                          "p-2.5 rounded-xl",
                          isNext ? "bg-emerald-100 text-emerald-600" : "bg-stone-100 text-stone-500"
                        )}>
                          {prayer.icon}
                        </div>
                        <span className={cn("font-semibold text-lg", isNext ? "text-stone-900" : "text-stone-600")}>
                          {prayer.label}
                        </span>
                      </div>
                      <span className={cn("font-bold text-xl tabular-nums", isNext ? "text-emerald-600" : "text-stone-800")}>
                        {prayer.time}
                      </span>
                    </div>
                  );
                })}
              </div>

              {/* Date Info */}
              {data && (
                <div className="text-center py-4">
                  <p className="text-stone-400 text-sm font-medium">
                    {data.date.readable} • {data.date.hijri.day} {data.date.hijri.month.tr || data.date.hijri.month.en} {data.date.hijri.year}
                  </p>
                </div>
              )}
            </motion.div>
          ) : activeTab === 'kible' ? (
            <motion.div
              key="kible"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              className="flex flex-col items-center justify-center py-12 space-y-12"
            >
              <div className="text-center space-y-2">
                <h2 className="text-2xl font-bold text-stone-900">Kıble Yönü</h2>
                <p className="text-stone-500 max-w-[240px] mx-auto">
                  Telefonunuzu düz tutun ve ok Kabe'yi gösterene kadar dönün.
                </p>
              </div>

              <div className="relative w-72 h-72 flex items-center justify-center">
                {/* Compass Background */}
                <div className="absolute inset-0 border-4 border-stone-200 rounded-full" />
                <div className="absolute inset-4 border border-stone-100 rounded-full" />
                
                {/* Cardinal Points */}
                <div className="absolute top-2 font-bold text-stone-400">K</div>
                <div className="absolute bottom-2 font-bold text-stone-400">G</div>
                <div className="absolute left-2 font-bold text-stone-400">B</div>
                <div className="absolute right-2 font-bold text-stone-400">D</div>

                {/* Compass Needle (Device Heading) */}
                <motion.div 
                  className="absolute inset-0 flex items-center justify-center"
                  animate={{ rotate: -deviceHeading }}
                  transition={{ type: "spring", stiffness: 50, damping: 15 }}
                >
                  <div className="w-1 h-full bg-stone-200 absolute left-1/2 -translate-x-1/2" />
                  <div className="w-full h-1 bg-stone-200 absolute top-1/2 -translate-y-1/2" />
                </motion.div>

                {/* Qibla Indicator */}
                {qiblaDirection !== null && (
                  <motion.div 
                    className="absolute inset-0 flex items-center justify-center"
                    animate={{ rotate: qiblaDirection - deviceHeading }}
                    transition={{ type: "spring", stiffness: 50, damping: 15 }}
                  >
                    <div className="flex flex-col items-center -translate-y-24">
                      <Navigation className="w-12 h-12 text-emerald-600 fill-emerald-600" />
                      <div className="bg-emerald-600 text-white text-[10px] font-bold px-2 py-0.5 rounded-full mt-2">KABE</div>
                    </div>
                  </motion.div>
                )}

                {/* Center Point */}
                <div className="w-4 h-4 bg-stone-900 rounded-full border-4 border-white shadow-sm z-10" />
              </div>

              <div className="bg-white p-4 rounded-2xl border border-stone-200 flex items-center gap-3">
                <Compass className="w-5 h-5 text-emerald-600" />
                <span className="font-semibold text-stone-700">
                  {qiblaDirection !== null ? `Kıble Açısı: ${Math.round(qiblaDirection)}°` : "Hesaplanıyor..."}
                </span>
              </div>
            </motion.div>
          ) : activeTab === 'ayarlar' ? (
            <motion.div
              key="ayarlar"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              className="space-y-6"
            >
              <div className="text-center space-y-2 mb-8">
                <h2 className="text-2xl font-bold text-stone-900">Hatırlatıcılar</h2>
                <p className="text-stone-500">Vakitlerden önce bildirim alın.</p>
              </div>

              {/* Notification Permission Status */}
              {notificationPermission !== 'granted' && (
                <div className="bg-amber-50 border border-amber-200 p-4 rounded-2xl space-y-3">
                  <div className="flex items-start gap-3">
                    <BellOff className="w-5 h-5 text-amber-600 mt-0.5" />
                    <div>
                      <p className="font-bold text-amber-900 text-sm">Bildirim İzni Gerekli</p>
                      <p className="text-amber-700 text-xs mt-1">
                        Hatırlatıcıların çalışması için tarayıcı bildirimlerine izin vermeniz gerekmektedir.
                      </p>
                    </div>
                  </div>
                  <button 
                    onClick={requestNotificationPermission}
                    className="w-full bg-amber-600 text-white font-bold py-2 rounded-xl text-sm hover:bg-amber-700 transition-colors"
                  >
                    İzin Ver
                  </button>
                </div>
              )}

              {notificationPermission === 'granted' && (
                <div className="bg-emerald-50 border border-emerald-200 p-4 rounded-2xl flex items-center gap-3">
                  <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                  <p className="font-bold text-emerald-900 text-sm">Bildirimler Aktif</p>
                </div>
              )}

              <div className="space-y-3">
                {Object.entries(reminders).map(([key, value]) => {
                  const config = value as any;
                  return (
                    <div key={key} className="bg-white border border-stone-200 p-4 rounded-2xl space-y-4">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <div className="p-2 bg-stone-100 rounded-lg text-stone-600">
                          {PRAYER_ICONS[key]}
                        </div>
                        <span className="font-bold text-stone-800">{PRAYER_LABELS[key]}</span>
                      </div>
                      <button
                        onClick={() => setReminders(prev => ({
                          ...prev,
                          [key]: { ...prev[key], enabled: !prev[key].enabled }
                        }))}
                        className={cn(
                          "w-12 h-6 rounded-full transition-colors relative",
                          config.enabled ? "bg-emerald-600" : "bg-stone-200"
                        )}
                      >
                        <div className={cn(
                          "absolute top-1 w-4 h-4 bg-white rounded-full transition-all",
                          config.enabled ? "left-7" : "left-1"
                        )} />
                      </button>
                    </div>
                    
                    {config.enabled && (
                      <div className="flex items-center justify-between pt-2 border-t border-stone-100">
                        <span className="text-sm text-stone-500 font-medium">Kaç dakika önce?</span>
                        <div className="flex items-center gap-3">
                          <button 
                            onClick={() => setReminders(prev => ({
                              ...prev,
                              [key]: { ...prev[key], minutesBefore: Math.max(1, prev[key].minutesBefore - 5) }
                            }))}
                            className="w-8 h-8 rounded-lg bg-stone-100 flex items-center justify-center font-bold text-stone-600"
                          >
                            -
                          </button>
                          <span className="w-12 text-center font-bold text-emerald-600">{config.minutesBefore} dk</span>
                          <button 
                            onClick={() => setReminders(prev => ({
                              ...prev,
                              [key]: { ...prev[key], minutesBefore: Math.min(60, prev[key].minutesBefore + 5) }
                            }))}
                            className="w-8 h-8 rounded-lg bg-stone-100 flex items-center justify-center font-bold text-stone-600"
                          >
                            +
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
            </motion.div>
          ) : null}
        </AnimatePresence>
      </main>

      {/* Bottom Navigation */}
      <nav className="p-4 bg-white border-t border-stone-200 flex items-center justify-around sticky bottom-0 z-20">
        <button 
          onClick={() => setActiveTab('vakitler')}
          className={cn(
            "flex flex-col items-center gap-1 p-2 transition-colors",
            activeTab === 'vakitler' ? "text-emerald-600" : "text-stone-400"
          )}
        >
          <Clock className="w-6 h-6" />
          <span className="text-xs font-bold">Vakitler</span>
        </button>
        <button 
          onClick={() => setActiveTab('kible')}
          className={cn(
            "flex flex-col items-center gap-1 p-2 transition-colors",
            activeTab === 'kible' ? "text-emerald-600" : "text-stone-400"
          )}
        >
          <Compass className="w-6 h-6" />
          <span className="text-xs font-bold">Kıble</span>
        </button>
        <button 
          onClick={() => setActiveTab('ayarlar')}
          className={cn(
            "flex flex-col items-center gap-1 p-2 transition-colors",
            activeTab === 'ayarlar' ? "text-emerald-600" : "text-stone-400"
          )}
        >
          <Settings className="w-6 h-6" />
          <span className="text-xs font-bold">Ayarlar</span>
        </button>
      </nav>

      {/* City Selector Modal */}
      <AnimatePresence>
        {showCitySelector && (
          <>
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setShowCitySelector(false)}
              className="fixed inset-0 bg-stone-900/40 backdrop-blur-sm z-40"
            />
            <motion.div 
              initial={{ y: "100%" }}
              animate={{ y: 0 }}
              exit={{ y: "100%" }}
              className="fixed bottom-0 left-0 right-0 max-w-md mx-auto bg-white rounded-t-[32px] p-8 z-50 max-h-[80vh] flex flex-col"
            >
              <div className="w-12 h-1.5 bg-stone-200 rounded-full mx-auto mb-8" />
              <h3 className="text-xl font-bold text-stone-900 mb-6">Şehir Seçin</h3>
              <div className="overflow-y-auto flex-1 grid grid-cols-2 gap-3 pb-8">
                {TURKISH_CITIES.map((c) => (
                  <button
                    key={c}
                    onClick={() => {
                      setCity(c);
                      setShowCitySelector(false);
                    }}
                    className={cn(
                      "p-4 rounded-2xl text-left font-semibold transition-all",
                      city === c ? "bg-emerald-600 text-white" : "bg-stone-50 text-stone-700 hover:bg-stone-100"
                    )}
                  >
                    {c}
                  </button>
                ))}
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* Error Toast */}
      {error && (
        <div className="fixed bottom-24 left-6 right-6 bg-red-500 text-white p-4 rounded-2xl shadow-lg z-50 flex items-center justify-between">
          <span className="font-medium">{error}</span>
          <button onClick={() => setError(null)} className="font-bold underline">Kapat</button>
        </div>
      )}
    </div>
  );
}
