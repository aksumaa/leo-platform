import Image from "next/image";

export function LandingImage({
  src,
  alt,
  className = "",
  priority = false,
  sizes = "(max-width: 768px) 100vw, 50vw",
}: {
  src: string;
  alt: string;
  className?: string;
  priority?: boolean;
  sizes?: string;
}) {
  return (
    <Image
      src={src}
      alt={alt}
      fill
      preload={priority}
      loading={priority ? undefined : "lazy"}
      sizes={sizes}
      className={`object-cover ${className}`}
    />
  );
}
