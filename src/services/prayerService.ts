import { PrayerTimes } from "../constants";

export async function fetchPrayerTimes(city: string): Promise<{ timings: PrayerTimes; date: any; meta: any }> {
  const response = await fetch(
    `https://api.aladhan.com/v1/timingsByCity?city=${city}&country=Turkey&method=13`
  );
  if (!response.ok) throw new Error("Vakitler alınamadı");
  const data = await response.json();
  return data.data;
}

export async function fetchQibla(lat: number, lng: number): Promise<number> {
  const response = await fetch(`https://api.aladhan.com/v1/qibla/${lat}/${lng}`);
  if (!response.ok) throw new Error("Kıble açısı alınamadı");
  const data = await response.json();
  return data.data.direction;
}

export function getNextPrayerWithDate(timings: PrayerTimes): { name: string; time: string; date: Date } {
  const now = new Date();
  const prayerNames: (keyof PrayerTimes)[] = ["Fajr", "Sunrise", "Dhuhr", "Asr", "Maghrib", "Isha"];
  const prayerLabels: Record<string, string> = {
    Fajr: "İmsak",
    Sunrise: "Güneş",
    Dhuhr: "Öğle",
    Asr: "İkindi",
    Maghrib: "Akşam",
    Isha: "Yatsı",
  };

  for (const name of prayerNames) {
    const timeStr = timings[name as keyof PrayerTimes];
    if (typeof timeStr !== 'string') continue;
    
    const [hours, minutes] = timeStr.split(":").map(Number);
    const prayerTime = new Date();
    prayerTime.setHours(hours, minutes, 0, 0);

    if (prayerTime > now) {
      return { name: prayerLabels[name], time: timings[name], date: prayerTime };
    }
  }

  // If all prayers today have passed, the next one is Fajr tomorrow
  const [hours, minutes] = timings.Fajr.split(":").map(Number);
  const tomorrowFajr = new Date();
  tomorrowFajr.setDate(tomorrowFajr.getDate() + 1);
  tomorrowFajr.setHours(hours, minutes, 0, 0);
  
  return { name: "İmsak", time: timings.Fajr, date: tomorrowFajr };
}
