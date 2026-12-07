import { useEffect, useRef, useState } from 'react';

/* Window-wide file drag overlay + clipboard paste, per active page. */
export function useFileIntake(onFiles, enabled = true) {
  const [fileDrag, setFileDrag] = useState(false);
  const cbRef = useRef(onFiles);
  cbRef.current = onFiles;

  useEffect(() => {
    if (!enabled) return undefined;
    let depth = 0;
    const hasFiles = (e) => [...(e.dataTransfer?.types || [])].includes('Files');

    const enter = (e) => { if (!hasFiles(e)) return; e.preventDefault(); depth++; setFileDrag(true); };
    const over = (e) => { if (hasFiles(e)) e.preventDefault(); };
    const leave = (e) => { if (!hasFiles(e)) return; depth = Math.max(0, depth - 1); if (!depth) setFileDrag(false); };
    const drop = (e) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      depth = 0; setFileDrag(false);
      if (e.dataTransfer.files?.length) cbRef.current?.([...e.dataTransfer.files]);
    };
    const end = () => { depth = 0; setFileDrag(false); };
    const paste = (e) => {
      const files = [...(e.clipboardData?.files || [])];
      if (files.length) { e.preventDefault(); cbRef.current?.(files); }
    };

    window.addEventListener('dragenter', enter);
    window.addEventListener('dragover', over);
    window.addEventListener('dragleave', leave);
    window.addEventListener('drop', drop);
    window.addEventListener('dragend', end);
    window.addEventListener('paste', paste);
    return () => {
      window.removeEventListener('dragenter', enter);
      window.removeEventListener('dragover', over);
      window.removeEventListener('dragleave', leave);
      window.removeEventListener('drop', drop);
      window.removeEventListener('dragend', end);
      window.removeEventListener('paste', paste);
    };
  }, [enabled]);

  return fileDrag;
}