import Image from "next/image";

export function Logo({ variant = "dark", className = "" }: { variant?: "dark" | "white"; className?: string }) {
  return (
    <Image
      src={variant === "white" ? "/brand/nexis-logo-white.png" : "/brand/nexis-logo-dark.png"}
      alt="NEXIS"
      width={variant === "white" ? 400 : 254}
      height={variant === "white" ? 105 : 66}
      className={`h-6 w-auto ${className}`}
      priority
    />
  );
}
