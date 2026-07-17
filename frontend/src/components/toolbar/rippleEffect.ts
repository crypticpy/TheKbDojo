// src/components/toolbar/rippleEffect.ts
import React from "react";

// Ripple effect implementation
export const createRippleEffect = (
  e: React.MouseEvent<HTMLButtonElement>,
  isDark: boolean,
) => {
  const button = e.currentTarget;
  const circle = document.createElement("span");
  const diameter = Math.max(button.clientWidth, button.clientHeight) * 1.6;
  const radius = diameter / 2;

  const rect = button.getBoundingClientRect();
  const x = e.clientX - rect.left;
  const y = e.clientY - rect.top;

  circle.style.width = circle.style.height = `${diameter}px`;
  circle.style.left = `${x - radius}px`;
  circle.style.top = `${y - radius}px`;
  circle.style.position = "absolute";
  circle.style.borderRadius = "50%";
  circle.style.backgroundColor = "rgba(255, 255, 255, 0.3)";
  circle.style.animation = "ripple 0.5s ease-out";
  circle.style.pointerEvents = "none";
  circle.style.zIndex = "1";
  circle.classList.add("ripple");

  // Remove existing ripples
  const ripples = button.getElementsByClassName("ripple");
  while (ripples.length > 0) {
    ripples[0].remove();
  }

  button.appendChild(circle);

  // Auto-remove after animation completes
  setTimeout(() => {
    if (circle.parentNode === button) {
      button.removeChild(circle);
    }
  }, 600);
};
