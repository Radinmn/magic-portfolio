"use client";

import { useEffect, useState } from "react";

/** The time where you are, filled in after the page loads. */
export function LocalTime({ timeZone }: { timeZone: string }) {
  const [time, setTime] = useState("");

  useEffect(() => {
    const format = new Intl.DateTimeFormat("en-CA", {
      timeZone,
      hour: "numeric",
      minute: "2-digit",
    });
    const update = () => setTime(format.format(new Date()));
    update();
    const timer = window.setInterval(update, 15000);
    return () => window.clearInterval(timer);
  }, [timeZone]);

  return <span suppressHydrationWarning>{time && `, ${time}`}</span>;
}
