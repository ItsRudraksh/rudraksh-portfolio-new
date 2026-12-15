"use client";

import { cn } from "@/lib/utils";
import { IconLayoutNavbarCollapse } from "@tabler/icons-react";
import {
  AnimatePresence,
  MotionValue,
  motion,
  useMotionValue,
  useReducedMotion,
  useSpring,
  useTransform,
} from "motion/react";

import { useEffect, useRef, useState } from "react";

const EASE_OUT: [number, number, number, number] = [0.23, 1, 0.32, 1];

export interface FloatingDockItem {
  title: string;
  icon: React.ReactNode;
  href: string;
  onClick?: (e: React.MouseEvent<HTMLAnchorElement>) => void;
  target?: string;
  rel?: string;
  active?: boolean;
}

function useCanHover(): boolean {
  const [canHover, setCanHover] = useState(() =>
    typeof window !== "undefined" && typeof window.matchMedia === "function"
      ? window.matchMedia("(hover: hover) and (pointer: fine)").matches
      : false
  );

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
      return;
    }
    const mq = window.matchMedia("(hover: hover) and (pointer: fine)");
    const sync = () => setCanHover(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  return canHover;
}

export const FloatingDock = ({
  items,
  desktopClassName,
  mobileClassName,
  itemClassName,
}: {
  items: FloatingDockItem[];
  desktopClassName?: string;
  mobileClassName?: string;
  itemClassName?: string;
}) => {
  return (
    <>
      <FloatingDockDesktop
        items={items}
        className={desktopClassName}
        itemClassName={itemClassName}
      />
      <FloatingDockMobile
        items={items}
        className={mobileClassName}
        itemClassName={itemClassName}
      />
    </>
  );
};

const FloatingDockMobile = ({
  items,
  className,
  itemClassName,
}: {
  items: FloatingDockItem[];
  className?: string;
  itemClassName?: string;
}) => {
  const [open, setOpen] = useState(false);
  const reduceMotion = useReducedMotion();

  return (
    <div className={cn("relative block md:hidden", className)}>
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{
              opacity: 0,
              transition: { duration: 0.14, ease: EASE_OUT },
            }}
            transition={{ duration: 0.16, ease: EASE_OUT }}
            className="absolute right-0 bottom-full mb-2 flex flex-col gap-2"
          >
            {items.map((item, idx) => {
              const reverseRank = items.length - 1 - idx;
              const enterDelay = reduceMotion
                ? 0
                : Math.min(0.08, Math.sqrt(reverseRank) * 0.022);

              return (
                <motion.div
                  key={item.title}
                  initial={
                    reduceMotion
                      ? { opacity: 0 }
                      : { opacity: 0, y: 8, scale: 0.94 }
                  }
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={
                    reduceMotion
                      ? { opacity: 0, transition: { duration: 0.12 } }
                      : {
                          opacity: 0,
                          y: 6,
                          scale: 0.95,
                          transition: { duration: 0.13, ease: EASE_OUT },
                        }
                  }
                  transition={{
                    duration: 0.18,
                    delay: enterDelay,
                    ease: EASE_OUT,
                  }}
                >
                  <a
                    href={item.href}
                    target={item.target}
                    rel={
                      item.rel ??
                      (item.target === "_blank"
                        ? "noopener noreferrer"
                        : undefined)
                    }
                    onClick={(e) => {
                      item.onClick?.(e);
                      setOpen(false);
                    }}
                    aria-label={item.title}
                    title={item.title}
                    className={cn(
                      "flex h-10 w-10 items-center justify-center rounded-full border border-white/15 bg-[#0b1813]/92 text-[#F4F8F5] backdrop-blur-xl transition-transform duration-150 ease-[var(--ease-out)] active:scale-[0.94]",
                      itemClassName,
                      item.active &&
                        "border-[#10E080]/70 bg-[#10E080]/20 text-[#10E080]"
                    )}
                  >
                    <div className="flex h-4 w-4 items-center justify-center">
                      {item.icon}
                    </div>
                  </a>
                </motion.div>
              );
            })}
          </motion.div>
        )}
      </AnimatePresence>
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-label={open ? "Close command dock" : "Open command dock"}
        aria-expanded={open}
        className="signal-glass-daylight flex h-10 w-10 items-center justify-center rounded-full text-[#F4F8F5] transition-transform duration-150 ease-[var(--ease-out)] active:scale-[0.94] focus-visible:outline-2 focus-visible:outline-[#10E080]"
      >
        <IconLayoutNavbarCollapse className="h-5 w-5 text-[#10E080]" />
      </button>
    </div>
  );
};

const FloatingDockDesktop = ({
  items,
  className,
  itemClassName,
}: {
  items: FloatingDockItem[];
  className?: string;
  itemClassName?: string;
}) => {
  const mouseX = useMotionValue(Infinity);
  const canHover = useCanHover();
  const reduceMotion = useReducedMotion();
  const enableMagnify = canHover && !reduceMotion;

  return (
    <div
      onMouseMove={enableMagnify ? (e) => mouseX.set(e.pageX) : undefined}
      onMouseLeave={enableMagnify ? () => mouseX.set(Infinity) : undefined}
      className={cn(
        "mx-auto hidden h-14 items-center gap-2.5 rounded-2xl border border-white/18 bg-[#08120e]/78 px-3 backdrop-blur-xl md:flex",
        className
      )}
    >
      {items.map((item) => (
        <IconContainer
          mouseX={mouseX}
          canHover={canHover}
          enableMagnify={enableMagnify}
          key={item.title}
          itemClassName={itemClassName}
          {...item}
        />
      ))}
    </div>
  );
};

function IconContainer({
  mouseX,
  canHover,
  enableMagnify,
  title,
  icon,
  href,
  onClick,
  target,
  rel,
  active,
  itemClassName,
}: FloatingDockItem & {
  mouseX: MotionValue<number>;
  canHover: boolean;
  enableMagnify: boolean;
  itemClassName?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);

  const distance = useTransform(mouseX, (val) => {
    if (!enableMagnify || !Number.isFinite(val)) return 9999;
    const bounds = ref.current?.getBoundingClientRect() ?? { x: 0, width: 0 };
    return val - bounds.x - bounds.width / 2;
  });

  const scaleTransform = useTransform(distance, [-135, 0, 135], [1, 1.38, 1]);
  const yTransform = useTransform(distance, [-135, 0, 135], [0, -6, 0]);

  const scale = useSpring(scaleTransform, {
    mass: 0.35,
    stiffness: 340,
    damping: 24,
  });
  const y = useSpring(yTransform, {
    mass: 0.35,
    stiffness: 340,
    damping: 24,
  });

  const [hovered, setHovered] = useState(false);

  return (
    <a
      href={href}
      onClick={onClick}
      target={target}
      rel={rel ?? (target === "_blank" ? "noopener noreferrer" : undefined)}
      aria-label={title}
      onMouseEnter={canHover ? () => setHovered(true) : undefined}
      onMouseLeave={canHover ? () => setHovered(false) : undefined}
      className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full transition-transform duration-150 ease-[var(--ease-out)] active:scale-[0.94] focus-visible:outline-2 focus-visible:outline-[#10E080]"
    >
      <AnimatePresence>
        {canHover && hovered && (
          <motion.div
            initial={{ opacity: 0, y: 6, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 4, scale: 0.96 }}
            transition={{ duration: 0.14, ease: EASE_OUT }}
            style={{ transformOrigin: "bottom center" }}
            className="pointer-events-none absolute -top-10 left-1/2 -translate-x-1/2 w-fit rounded-md border border-white/15 bg-[#08120e]/95 px-2.5 py-1 font-mono text-[11px] whitespace-pre text-[#F4F8F5] shadow-md"
          >
            {title}
          </motion.div>
        )}
      </AnimatePresence>

      <motion.div
        ref={ref}
        style={
          enableMagnify
            ? { scale, y, transformOrigin: "bottom center" }
            : undefined
        }
        className={cn(
          "relative flex h-10 w-10 items-center justify-center rounded-full border border-white/15 bg-[#0b1813]/92 text-[#F4F8F5] transition-[border-color,background-color,color] duration-150 ease-[var(--ease-out)]",
          itemClassName,
          canHover && hovered && "border-[#10E080]/55",
          active && "border-[#10E080]/75 bg-[#10E080]/18 text-[#10E080]"
        )}
      >
        <div className="flex h-[18px] w-[18px] items-center justify-center">
          {icon}
        </div>
      </motion.div>
    </a>
  );
}
