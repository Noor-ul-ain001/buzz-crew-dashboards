import Image from "next/image";
import { Cloud, Flower, Heart, Plant, Sparks } from "./decor";
import { FitStage } from "./fit-stage";

type AuthSceneProps = {
  title: string;
  subtitle: string;
  children: React.ReactNode;
};

/**
 * The shared sign-in / sign-up stage: lavender room, tall cream clay card,
 * the Buzz Crew logo above a second clay card that holds the form.
 *
 * Breakpoints
 *  - base (< 640px, phones): compact card that fills the width, no scenery
 *  - sm   (≥ 640px): full-size card, still no scenery
 *  - lg   (≥ 1024px): wider card (480px, 500px on xl) with scenery around it
 *  - xl+  : FitStage scales the whole stage up a little to fill big screens
 */
export function AuthScene({ title, subtitle, children }: AuthSceneProps) {
  return (
    <main className="relative flex h-dvh w-full items-center justify-center overflow-hidden px-3 sm:px-6">
      {/* soft hills behind the card, bottom right */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 hidden lg:block">
        <div className="absolute bottom-[10%] left-1/2 ml-[150px] h-[38vh] w-[29vh] rounded-t-full bg-[#c8afe0]" />
        <div className="absolute bottom-[10%] left-1/2 ml-[290px] h-[30vh] w-[24vh] rounded-t-full bg-[#bea2d9]" />
      </div>
      {/* floor */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-[12%] bg-gradient-to-b from-[#c4c2e4] to-[#c1a6d6] lg:h-[16%]"
      />

      {/* the stage: everything is positioned against the card width */}
      <FitStage className="relative w-full max-w-[400px] shrink-0 sm:max-w-[420px] lg:max-w-[480px] xl:max-w-[500px]">
        {/* scenery, large screens only */}
        <Cloud className="bz-float pointer-events-none absolute -left-[190px] top-[70px] hidden w-[130px] drop-shadow-[0_10px_12px_rgba(74,43,114,0.18)] lg:block" />
        <Cloud className="bz-float-slow pointer-events-none absolute -right-[160px] top-[250px] hidden w-[105px] drop-shadow-[0_10px_12px_rgba(74,43,114,0.18)] lg:block" />
        <Plant className="bz-soft-shadow pointer-events-none absolute -left-[155px] bottom-[20px] z-20 hidden w-[160px] lg:block" />
        <Flower className="bz-soft-shadow pointer-events-none absolute -right-[140px] bottom-[30px] z-20 hidden w-[120px] lg:block" />

        {/* tall outer card, wraps the form card with an even inset on all sides */}
        <div className="bz-clay-outer absolute inset-0 rounded-[36px] sm:rounded-[48px]" aria-hidden="true" />

        <div className="relative flex flex-col items-center pt-6 sm:pt-9">
          <Heart className="h-6 w-7 sm:h-7 sm:w-8" />

          <div className="mt-2 flex items-center gap-2 sm:mt-3 sm:gap-3">
            <Sparks />
            <h1 className="bz-display text-[1.85rem] font-semibold leading-none tracking-tight text-[var(--bz-violet)] sm:text-[2.4rem] lg:text-[2.6rem]">
              {title}
            </h1>
            <Sparks flip />
          </div>
          <p className="mt-2 px-4 text-center text-[0.9rem] font-semibold text-[var(--bz-muted)] sm:mt-3 sm:text-[0.98rem]">
            {subtitle}
          </p>

          {/* full logo, sitting above the form card */}
          <div className="mb-4 mt-3 w-[115px] sm:mb-5 sm:mt-4 sm:w-[165px] lg:w-[180px]">
            <Image
              src="/logo-full.png"
              alt="The Buzz Crew"
              width={441}
              height={463}
              loading="eager"
              fetchPriority="high"
              sizes="180px"
              className="h-auto w-full drop-shadow-[0_12px_14px_rgba(52,29,104,0.25)]"
            />
          </div>

          {/* inner form card */}
          <section className="bz-clay-inner relative z-10 mb-3 w-[calc(100%-1.5rem)] rounded-[28px] px-4 pb-5 pt-6 sm:mb-[1.375rem] sm:w-[calc(100%-2.75rem)] sm:rounded-[36px] sm:px-7 sm:pb-7 sm:pt-8 lg:px-9">
            {children}
          </section>
        </div>
      </FitStage>
    </main>
  );
}
