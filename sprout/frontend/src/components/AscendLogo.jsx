export default function AscendLogo({ className, themed = false }) {
  return (
    <span className={`inline-flex shrink-0 items-center justify-center overflow-hidden ${className}`}>
      <img
        src="/icons/ascend-logo.png"
        alt=""
        className={`h-full w-full scale-[1.85] object-contain ${themed ? "ascend-logo-themed" : ""}`}
      />
    </span>
  );
}
