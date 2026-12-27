"use client";

import { HAPPY_NEW_YEAR, NY_TEXT } from "@/config/newyear.config";
import React, { useState } from "react";
import { motion } from "framer-motion";

interface PermissionLoadingStateProps {
  logoUrl?: string | null;
}

const DEFAULT_LOGO_URL =
  "https://indiekonnect.com/backend/storage/logos/MmVFOudCiVU3Y8C0sf2gEEXna5jSKroCDj8xYMo0.png";

// Black / gray dots
const DOT_COLORS = ["#111111", "#6B7280", "#111111"];

const Loding: React.FC<PermissionLoadingStateProps> = ({ logoUrl }) => {
  const requestedLogo = logoUrl || DEFAULT_LOGO_URL;
  const [failedLogo, setFailedLogo] = useState<string | null>(null);
  const displayLogo = failedLogo === requestedLogo ? DEFAULT_LOGO_URL : requestedLogo;

  return (
    <div className="flex min-h-[45vh] w-full flex-col items-center justify-center overflow-hidden rounded-xl bg-white p-4 font-poppins">
      {/* Logo with soft glow */}
      <div className="relative flex items-center justify-center">
        <motion.div
          className="absolute h-[110px] w-[110px] rounded-full"
          animate={{ scale: [1, 1.15, 1], opacity: [0.6, 1, 0.6] }}
          transition={{
            duration: 2,
            repeat: Infinity,
            ease: "easeInOut",
          }}
        />

        <motion.img
          key={displayLogo}
          src={displayLogo}
          alt="IndieKonnect Logo"
          className="relative z-10 block max-h-[80px] max-w-[180px] object-contain"
          referrerPolicy="no-referrer"
          initial={{ opacity: 0, scale: 0.9, y: 8 }}
          animate={{
            opacity: 1,
            scale: [1, 1.04, 1],
            y: 0,
          }}
          transition={{
            opacity: { duration: 0.5 },
            y: { duration: 0.5 },
            scale: {
              duration: 2,
              repeat: Infinity,
              ease: "easeInOut",
            },
          }}
          onError={() => {
            if (displayLogo !== DEFAULT_LOGO_URL) {
              setFailedLogo(requestedLogo);
            }
          }}
        />
      </div>

      {/* Loading text + black/gray dots */}
      <motion.div
        className="mt-3 flex items-center gap-2 text-xs font-medium text-[#4A5568]"
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, delay: 0.2 }}
      >
        <span>{HAPPY_NEW_YEAR ? NY_TEXT.loader.replace("…", "") : "Loading"}</span>
        <span className="flex items-center gap-1">
          {DOT_COLORS.map((color, i) => (
            <motion.span
              key={i}
              className="inline-block h-1 w-1 rounded-full"
              style={{ backgroundColor: color }}
              animate={{ y: [0, -5, 0], opacity: [0.5, 1, 0.5] }}
              transition={{
                duration: 0.9,
                repeat: Infinity,
                ease: "easeInOut",
                delay: i * 0.15,
              }}
            />
          ))}
        </span>
      </motion.div>
    </div>
  );
};

export default Loding;