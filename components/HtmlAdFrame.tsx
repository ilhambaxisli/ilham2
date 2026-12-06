import React, { useEffect, useMemo, useState } from 'react';
import { ShoppingCart } from 'lucide-react';

interface HtmlAdFrameProps {
  html: string;
  title?: string;
  className?: string;
  interactive?: boolean;
}

const BASE_RESET_STYLE = `<style data-ad-reset>
html,body{margin:0!important;padding:0!important;width:100%!important;height:100%!important;overflow:hidden!important;box-sizing:border-box;}
*,*::before,*::after{box-sizing:border-box;}
</style>`;

const buildSandboxedSrcDoc = (rawHtml: string): string => {
  const trimmed = (rawHtml || '').trim();
  if (!trimmed) return '';

  const hasDocShell = /<html[\s>]/i.test(trimmed) || /<!doctype\s+html/i.test(trimmed);
  if (hasDocShell) {
    if (/<head[\s>]/i.test(trimmed)) {
      return trimmed.replace(/<head([^>]*)>/i, `<head$1>${BASE_RESET_STYLE}`);
    }
    return trimmed.replace(/<html([^>]*)>/i, `<html$1><head>${BASE_RESET_STYLE}</head>`);
  }

  return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
${BASE_RESET_STYLE}
</head>
<body>${trimmed}</body>
</html>`;
};

const HtmlAdFrame: React.FC<HtmlAdFrameProps> = ({
  html,
  title = 'Reklam',
  className = '',
  interactive = false,
}) => {
  const srcDoc = useMemo(() => buildSandboxedSrcDoc(html), [html]);
  const [isFrameLoading, setIsFrameLoading] = useState(true);

  useEffect(() => {
    setIsFrameLoading(true);
    const safety = window.setTimeout(() => setIsFrameLoading(false), 3000);
    return () => window.clearTimeout(safety);
  }, [srcDoc]);

  if (!srcDoc) return null;

  return (
    <div className="relative flex-1 self-stretch min-h-0 w-full h-full overflow-hidden">
      {isFrameLoading && (
        <div className="absolute inset-0 z-[4] flex items-center justify-center bg-gray-50/95 pointer-events-none">
          <div className="relative flex items-center justify-center">
            <div className="absolute inset-0 bg-green-100 rounded-full blur-md opacity-70 animate-pulse" />
            <ShoppingCart className="relative w-6 h-6 sm:w-7 sm:h-7 text-green-600 animate-spin" strokeWidth={1.7} />
          </div>
        </div>
      )}
      <iframe
        title={title}
        srcDoc={srcDoc}
        sandbox="allow-scripts allow-popups allow-popups-to-escape-sandbox"
        scrolling="no"
        referrerPolicy="no-referrer"
        onLoad={() => setIsFrameLoading(false)}
        className={`absolute inset-0 w-full h-full border-0 block bg-transparent transition-opacity duration-200 ${
          isFrameLoading ? 'opacity-0' : 'opacity-100'
        } ${interactive ? 'pointer-events-auto' : 'pointer-events-none select-none'} ${className}`}
      />
    </div>
  );
};

export default HtmlAdFrame;
