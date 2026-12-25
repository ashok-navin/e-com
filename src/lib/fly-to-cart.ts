/**
 * Realistic parabolic "Fly-to-Cart" animation utility for Buddy Craftwork.
 * Sends a circular product thumbnail arcing gracefully from the Add button to the header/mobile Cart icon,
 * leaving a subtle gold sparkle trail and triggering a crimson-gold badge bounce on impact.
 */
export function flyToCart(
  sourceEventOrElement: React.MouseEvent | MouseEvent | HTMLElement | null | undefined,
  imageSrc: string,
  quantity = 1
) {
  if (typeof window === "undefined" || typeof document === "undefined") return;
  if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

  try {
    let startX = window.innerWidth / 2;
    let startY = window.innerHeight / 2;

    if (sourceEventOrElement) {
      if ("clientX" in sourceEventOrElement && typeof sourceEventOrElement.clientX === "number") {
        startX = sourceEventOrElement.clientX;
        startY = sourceEventOrElement.clientY;
        if (startX === 0 && startY === 0 && "currentTarget" in sourceEventOrElement) {
          const el = sourceEventOrElement.currentTarget as HTMLElement | null;
          if (el) {
            const rect = el.getBoundingClientRect();
            startX = rect.left + rect.width / 2;
            startY = rect.top + rect.height / 2;
          }
        }
      } else if ("getBoundingClientRect" in sourceEventOrElement) {
        const rect = (sourceEventOrElement as HTMLElement).getBoundingClientRect();
        startX = rect.left + rect.width / 2;
        startY = rect.top + rect.height / 2;
      }
    }

    const desktopCart = document.getElementById("header-cart-btn");
    const mobileCart = document.getElementById("mobile-cart-btn");

    let targetEl: HTMLElement | null = null;
    if (desktopCart && desktopCart.offsetParent !== null && desktopCart.getBoundingClientRect().width > 0) {
      targetEl = desktopCart;
    } else if (mobileCart && mobileCart.offsetParent !== null && mobileCart.getBoundingClientRect().width > 0) {
      targetEl = mobileCart;
    } else {
      targetEl = desktopCart || mobileCart;
    }

    let endX = window.innerWidth - 60;
    let endY = 40;

    if (targetEl) {
      const targetRect = targetEl.getBoundingClientRect();
      if (targetRect.width > 0 && targetRect.height > 0) {
        endX = targetRect.left + targetRect.width / 2;
        endY = targetRect.top + targetRect.height / 2;
      }
    }

    const particle = document.createElement("div");
    particle.className = "fly-particle";
    const img = document.createElement("img");
    img.src = imageSrc || "/brand/buddy-craftwork-logo.jpg";
    img.alt = "";
    particle.appendChild(img);
    document.body.appendChild(particle);

    const isMobile = window.innerWidth < 600;
    const size = isMobile ? 50 : 64;
    const half = size / 2;

    const cpX = (startX + endX) / 2;
    const arcHeight = Math.min(180, Math.max(90, Math.abs(startY - endY) * 0.45));
    const cpY = Math.min(startY, endY) - arcHeight;

    const duration = 720;
    const startTime = performance.now();
    let lastSparkleTime = 0;

    const spawnSparkle = (sx: number, sy: number) => {
      const sparkle = document.createElement("div");
      sparkle.className = "fly-sparkle-trail";
      const glyphs = ["✦", "✧", "❖", "✦"];
      sparkle.textContent = glyphs[Math.floor(Math.random() * glyphs.length)];
      sparkle.style.left = `${sx + (Math.random() - 0.5) * 18}px`;
      sparkle.style.top = `${sy + (Math.random() - 0.5) * 18}px`;
      document.body.appendChild(sparkle);
      setTimeout(() => sparkle.remove(), 650);
    };

    const tick = (now: number) => {
      const elapsed = now - startTime;
      const t = Math.min(1, elapsed / duration);
      const ease = 1 - Math.pow(1 - t, 3);

      const invT = 1 - ease;
      const x = invT * invT * startX + 2 * invT * ease * cpX + ease * ease * endX;
      const y = invT * invT * startY + 2 * invT * ease * cpY + ease * ease * endY;

      const scale = 1 - 0.65 * ease;
      const opacity = t > 0.85 ? 1 - (t - 0.85) / 0.15 : 1;

      particle.style.transform = `translate3d(${x - half}px, ${y - half}px, 0) scale(${scale})`;
      particle.style.opacity = `${opacity}`;

      if (now - lastSparkleTime > 70 && t < 0.9) {
        spawnSparkle(x, y);
        lastSparkleTime = now;
      }

      if (t < 1) {
        requestAnimationFrame(tick);
      } else {
        particle.remove();

        const shockwave = document.createElement("div");
        shockwave.className = "fly-impact-shockwave";
        shockwave.style.left = `${endX}px`;
        shockwave.style.top = `${endY}px`;
        document.body.appendChild(shockwave);
        setTimeout(() => shockwave.remove(), 600);

        const plusOne = document.createElement("div");
        plusOne.className = "fly-plus-one";
        plusOne.textContent = `+${Math.max(1, quantity)}`;
        plusOne.style.left = `${endX}px`;
        plusOne.style.top = `${endY - 10}px`;
        document.body.appendChild(plusOne);
        setTimeout(() => plusOne.remove(), 850);

        if (targetEl) {
          targetEl.animate(
            [
              { transform: "scale(1)" },
              { transform: "scale(1.18)" },
              { transform: "scale(0.95)" },
              { transform: "scale(1)" },
            ],
            { duration: 360, easing: "cubic-bezier(0.2, 0.8, 0.2, 1)" }
          );
        }
      }
    };

    requestAnimationFrame(tick);
  } catch {
    // Graceful silent fallback
  }
}
