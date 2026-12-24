import React, { useEffect, useMemo, useState } from 'react';
import type { DocumentFontFamily } from '../types';
import { cropAndEnhanceFiguresFromScan } from '../lib/cropEnhanceFigure';
import { renderPhysicsMarkdownToHtml, sanitizeEditedHtml } from '../lib/renderPhysicsMarkdown';

interface PhysicsPaperViewProps {
  markdown: string;
  editedHtml?: string;
  originalDataUrl?: string;
  pageNumber: number;
  fontFamily: DocumentFontFamily;
  scopeSuffix?: string;
  className?: string;
}

export const PhysicsPaperView: React.FC<PhysicsPaperViewProps> = ({
  markdown,
  editedHtml,
  originalDataUrl = '',
  pageNumber,
  fontFamily,
  scopeSuffix = 'view',
  className = '',
}) => {
  const [figureImages, setFigureImages] = useState<Record<string, string>>({});

  useEffect(() => {
    if (editedHtml || !originalDataUrl || !markdown.includes('[[FIGURE:')) {
      setFigureImages({});
      return;
    }

    let cancelled = false;
    cropAndEnhanceFiguresFromScan(originalDataUrl, markdown)
      .then((cropped) => {
        if (!cancelled) {
          setFigureImages(cropped);
        }
      })
      .catch(() => {
        if (!cancelled) setFigureImages({});
      });

    return () => {
      cancelled = true;
    };
  }, [editedHtml, originalDataUrl, markdown]);

  const renderedHtml = useMemo(() => {
    if (editedHtml && editedHtml.trim().length > 0) {
      return sanitizeEditedHtml(editedHtml);
    }
    return renderPhysicsMarkdownToHtml(markdown, {
      pageScope: `p${pageNumber}_${scopeSuffix}`,
      katexOutput: 'htmlAndMathml',
      figureImages,
    });
  }, [editedHtml, markdown, pageNumber, scopeSuffix, figureImages]);

  const fontClass =
    fontFamily === 'arial'
      ? 'font-arial'
      : fontFamily === 'be-vietnam'
      ? 'font-be-vietnam'
      : 'font-times';

  return (
    <div
      className={`physics-paper ${fontClass} ${className}`}
      // Content is strictly sanitized by DOMPurify + KaTeX trust:false
      dangerouslySetInnerHTML={{ __html: renderedHtml }}
    />
  );
};
