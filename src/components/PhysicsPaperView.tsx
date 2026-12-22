import React, { useEffect, useMemo, useState } from 'react';
import type { DocumentFontFamily } from '../types';
import { cropAndEnhanceFiguresFromScan } from '../lib/cropEnhanceFigure';
import { renderPhysicsMarkdownToHtml } from '../lib/renderPhysicsMarkdown';

interface PhysicsPaperViewProps {
  markdown: string;
  originalDataUrl?: string;
  pageNumber: number;
  fontFamily: DocumentFontFamily;
  scopeSuffix?: string;
  className?: string;
}

export const PhysicsPaperView: React.FC<PhysicsPaperViewProps> = ({
  markdown,
  originalDataUrl = '',
  pageNumber,
  fontFamily,
  scopeSuffix = 'view',
  className = '',
}) => {
  const [figureImages, setFigureImages] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!originalDataUrl || !markdown.includes('[[FIGURE:')) {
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
  }, [originalDataUrl, markdown]);

  const renderedHtml = useMemo(() => {
    return renderPhysicsMarkdownToHtml(markdown, {
      pageScope: `p${pageNumber}_${scopeSuffix}`,
      katexOutput: 'htmlAndMathml',
      figureImages,
    });
  }, [markdown, pageNumber, scopeSuffix, figureImages]);

  const fontClass =
    fontFamily === 'arial'
      ? 'font-arial'
      : fontFamily === 'be-vietnam'
      ? 'font-be-vietnam'
      : 'font-times';

  return (
    <div
      className={`physics-paper ${fontClass} ${className}`}
      // Content is strictly sanitized by DOMPurify + KaTeX trust:false inside renderPhysicsMarkdownToHtml
      dangerouslySetInnerHTML={{ __html: renderedHtml }}
    />
  );
};
