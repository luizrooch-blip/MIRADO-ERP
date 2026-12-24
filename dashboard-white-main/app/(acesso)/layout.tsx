import Image from "next/image";

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-2">
      <main className="flex flex-col p-6 sm:p-10">
        <p className="wide text-base font-semibold">Dashboard White</p>
        <div className="vidro m-auto my-10 w-full max-w-md rounded-lg p-6 sm:mx-auto sm:my-auto sm:p-9">{children}</div>
      </main>
      <div className="sticky top-[13px] m-[13px] hidden h-[calc(100dvh-26px)] overflow-hidden rounded-lg lg:block"><div className="relative size-full"><Image src="/retrato.webp" alt="" fill priority sizes="50vw" className="object-cover object-[50%_28%]" /></div></div>
    </div>
  );
}
