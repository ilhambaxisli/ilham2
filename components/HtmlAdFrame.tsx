import React, { useEffect, useMemo, useState } from 'react';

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
        <div className="absolute inset-0 z-[4] flex flex-col items-center justify-center p-2.5 bg-gradient-to-br from-amber-50/85 via-gray-100/75 to-emerald-50/70 backdrop-blur-md pointer-events-none">
          <div className="w-11/12 h-3/5 rounded-lg bg-white/55 blur-[2px] animate-pulse" />
          <div className="mt-2 w-3/4 h-2.5 rounded-full bg-white/60 blur-[1px] animate-pulse" />
        </div>
      )}
      <iframe
        title={title}
        srcDoc={srcDoc}
        sandbox="allow-scripts allow-popups allow-popups-to-escape-sandbox"
        scrolling="no"
        referrerPolicy="no-referrer"
        onLoad={() => setIsFrameLoading(false)}
        className={`absolute inset-0 w-full h-full border-0 block bg-transparent transition-[filter,opacity,transform] duration-300 ease-out ${
          isFrameLoading ? 'opacity-45 blur-md scale-[1.03]' : 'opacity-100 blur-0 scale-100'
        } ${interactive ? 'pointer-events-auto' : 'pointer-events-none select-none'} ${className}`}
      />
    </div>
  );
};

export default HtmlAdFrame;
