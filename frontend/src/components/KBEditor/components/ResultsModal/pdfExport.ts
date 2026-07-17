// Extracted from ResultsModal.tsx (WP-5.2 split) — PDF export.
// Core DOM/canvas/PDF generation logic only; the caller (ResultsModal/index.tsx)
// keeps the try/catch + "PDF export failed" toast per WP-4.4.

import jsPDF from "jspdf";
import html2canvas from "html2canvas";

/**
 * Renders `contentHtml` (+ optional `sourcesHtml`) under `title` into an
 * off-screen container, rasterizes it, and saves a paginated PDF as
 * `filename`. Throws on failure — the caller is responsible for handling
 * errors (e.g. showing a toast).
 */
export async function exportContentAsPdf(
  title: string,
  contentHtml: string,
  sourcesHtml: string,
  filename: string,
): Promise<void> {
  // Create a temporary container for PDF generation
  const tempContainer = document.createElement("div");
  tempContainer.style.position = "absolute";
  tempContainer.style.left = "-9999px";
  tempContainer.style.top = "0";
  tempContainer.style.width = "800px";
  tempContainer.style.padding = "40px";
  tempContainer.style.backgroundColor = "white";
  tempContainer.style.color = "black";
  tempContainer.style.fontFamily = "Arial, sans-serif";
  tempContainer.style.fontSize = "14px";
  tempContainer.style.lineHeight = "1.6";

  const titleHtml = `<h1 style="color: black; margin-bottom: 20px; font-size: 24px; font-weight: bold;">${title}</h1>`;

  tempContainer.innerHTML = titleHtml + contentHtml + sourcesHtml;

  // Apply specific styles to ensure visibility
  const allElements = tempContainer.querySelectorAll("*");
  allElements.forEach((el: any) => {
    if (el.style) {
      // Ensure text is visible
      if (
        !el.style.color ||
        el.style.color === "white" ||
        el.style.color === "#fff" ||
        el.style.color === "#ffffff"
      ) {
        el.style.color = "black";
      }
      // Ensure code blocks are styled
      if (el.tagName === "PRE" || el.tagName === "CODE") {
        el.style.backgroundColor = "#f5f5f5";
        el.style.padding = "10px";
        el.style.borderRadius = "4px";
        el.style.color = "#333";
        el.style.fontFamily = "monospace";
      }
      // Style headings
      if (el.tagName && el.tagName.match(/^H[1-6]$/)) {
        el.style.color = "black";
        el.style.marginTop = "15px";
        el.style.marginBottom = "10px";
      }
      // Style lists
      if (el.tagName === "UL" || el.tagName === "OL") {
        el.style.marginLeft = "20px";
        el.style.color = "black";
      }
      // Style blockquotes
      if (el.tagName === "BLOCKQUOTE") {
        el.style.borderLeft = "4px solid #ddd";
        el.style.paddingLeft = "15px";
        el.style.marginLeft = "0";
        el.style.color = "#555";
      }
    }
  });

  // Append to body temporarily
  document.body.appendChild(tempContainer);

  // Generate PDF using html2canvas with better options
  const canvas = await html2canvas(tempContainer, {
    backgroundColor: "#ffffff",
    scale: 2, // Higher quality
    logging: false,
    useCORS: true,
    allowTaint: true,
  });

  // Remove temporary container
  document.body.removeChild(tempContainer);

  const imgData = canvas.toDataURL("image/png");
  const pdf = new jsPDF("p", "mm", "a4");
  const imgWidth = 190; // Leave margins
  const pageHeight = 277; // A4 height minus margins
  const imgHeight = (canvas.height * imgWidth) / canvas.width;
  let heightLeft = imgHeight;
  let position = 10; // Top margin

  pdf.addImage(imgData, "PNG", 10, position, imgWidth, imgHeight);
  heightLeft -= pageHeight;

  while (heightLeft > 0) {
    position = heightLeft - imgHeight + 10;
    pdf.addPage();
    pdf.addImage(imgData, "PNG", 10, position, imgWidth, imgHeight);
    heightLeft -= pageHeight;
  }

  pdf.save(filename);
}
