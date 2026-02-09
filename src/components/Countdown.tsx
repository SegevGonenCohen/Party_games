import { useState, useEffect } from "react";

interface CountdownProps {
  targetTime: string;
  onComplete?: () => void;
}

export default function Countdown({ targetTime, onComplete }: CountdownProps) {
  const [timeLeft, setTimeLeft] = useState(() => calcTimeLeft(targetTime));

  useEffect(() => {
    const interval = setInterval(() => {
      const left = calcTimeLeft(targetTime);
      setTimeLeft(left);
      if (left.total <= 0) {
        clearInterval(interval);
        onComplete?.();
      }
    }, 1000);

    return () => clearInterval(interval);
  }, [targetTime, onComplete]);

  if (timeLeft.total <= 0) {
    return (
      <span className="text-orange-300 font-semibold" role="timer" aria-label="Time is up">
        Time's up!
      </span>
    );
  }

  const parts: string[] = [];
  if (timeLeft.hours > 0) parts.push(`${timeLeft.hours}h`);
  parts.push(`${timeLeft.minutes.toString().padStart(2, "0")}m`);
  parts.push(`${timeLeft.seconds.toString().padStart(2, "0")}s`);

  return (
    <span
      className="font-mono text-lg font-bold tabular-nums"
      role="timer"
      aria-label={`${timeLeft.hours} hours, ${timeLeft.minutes} minutes, ${timeLeft.seconds} seconds remaining`}
    >
      {parts.join(":")}
    </span>
  );
}

function calcTimeLeft(targetTime: string) {
  const diff = new Date(targetTime).getTime() - Date.now();
  if (diff <= 0) return { total: 0, hours: 0, minutes: 0, seconds: 0 };

  return {
    total: diff,
    hours: Math.floor(diff / (1000 * 60 * 60)),
    minutes: Math.floor((diff / (1000 * 60)) % 60),
    seconds: Math.floor((diff / 1000) % 60),
  };
}
