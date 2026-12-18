import Image from "next/image";

type LogoProps = {
  size?: number;
  withWordmark?: boolean;
};

export function Logo({ size = 24, withWordmark = true }: LogoProps) {
  return (
    <span className="aq-logo">
      <Image
        src="/aquila-logo-512.png"
        alt={withWordmark ? "" : "Aquila"}
        aria-hidden={withWordmark ? true : undefined}
        width={size}
        height={size}
        style={{ width: size, height: size }}
      />
      {withWordmark ? <span className="aq-logo-word">Aquila</span> : null}
    </span>
  );
}

export default Logo;
