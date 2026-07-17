// src/components/toolbar/useToolbarButtonClick.ts
import React, { useState } from "react";
import { Editor } from "@tiptap/react";
import { createRippleEffect } from "./rippleEffect";

// Wraps a toolbar action with the ripple animation and the brief
// "last clicked" highlight used by the toolbar buttons.
export function useToolbarButtonClick(editor: Editor | null, isDark: boolean) {
  const [lastClickedButton, setLastClickedButton] = useState<string | null>(
    null,
  );

  const handleButtonClick = (callback: () => void, buttonId: string) => {
    return (e: React.MouseEvent<HTMLButtonElement>) => {
      if (!editor) {
        return;
      }
      createRippleEffect(e, isDark);
      setLastClickedButton(buttonId);
      callback();

      // Reset animation after a short delay
      setTimeout(() => {
        setLastClickedButton(null);
      }, 300);
    };
  };

  return { handleButtonClick, lastClickedButton };
}
