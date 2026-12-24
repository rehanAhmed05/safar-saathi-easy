import { useEffect, useState } from 'react';
import { Check, Copy, Download, Terminal } from 'lucide-react';
import type { PythonBundleFile } from '../types';

export default function PythonSystemView() {
  const [files, setFiles] = useState<PythonBundleFile[]>([]);
  const [activeName, setActiveName] = useState<string>('safar_saathi.py');
  const [copied, setCopied] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch('/api/python-files')
      .then((r) => r.json())
      .then((data: PythonBundleFile[]) => {
        setFiles(data);
        if (data[0]) setActiveName(data[0].filename);
      })
      .finally(() => setLoading(false));
  }, []);

  const activeFile = files.find((f) => f.filename === activeName) ?? files[0];

  function copyCode() {
    if (!activeFile) return;
    navigator.clipboard.writeText(activeFile.content).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    });
  }

  function downloadFile(file: PythonBundleFile) {
    const blob = new Blob([file.content], { type: 'text/plain;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = file.filename;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 border-b border-slate-200 pb-4 md:flex-row md:items-end">
        <div>
          <p className="text-xs text-slate-500">
            Flask, SQLite, and CLI version in <span className="font-mono">/python/</span>
          </p>
          <h2 className="mt-1 text-2xl font-semibold text-[#0F1F3D]">
            Python System Code
          </h2>
        </div>

        <button
          type="button"
          onClick={() => files.forEach((f) => downloadFile(f))}
          disabled={files.length === 0}
          className="inline-flex h-10 shrink-0 items-center gap-2 whitespace-nowrap rounded-md bg-[#0F1F3D] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#182E54] disabled:opacity-50"
        >
          <Download className="h-4 w-4" />
          Download All Files
        </button>
      </div>

      {/* Quick Run Instructions */}
      <section className="grid divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white md:grid-cols-2 md:divide-x md:divide-y-0">
        <div className="p-4">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#0F1F3D]">
            <Terminal className="h-4 w-4 text-amber-600" />
            <span>Interactive CLI</span>
          </div>
          <pre className="mt-2.5 overflow-x-auto rounded-md bg-[#0F1F3D] p-3 font-mono text-xs text-slate-100">
{`pip install -r requirements.txt
python safar_saathi.py --cli`}
          </pre>
        </div>

        <div className="p-4">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#0F1F3D]">
            <Terminal className="h-4 w-4 text-teal-700" />
            <span>Flask + SQLite server</span>
          </div>
          <pre className="mt-2.5 overflow-x-auto rounded-md bg-[#0F1F3D] p-3 font-mono text-xs text-slate-100">
{`export GEMINI_API_KEY="your_key"
python safar_saathi.py`}
          </pre>
        </div>
      </section>

      {/* Code Viewer */}
      <section className="overflow-hidden rounded-lg border border-slate-200 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50 px-4 py-2.5">
          <div className="flex items-center gap-1" role="tablist">
            {files.map((f) => (
              <button
                key={f.filename}
                type="button"
                role="tab"
                aria-selected={activeFile?.filename === f.filename}
                onClick={() => setActiveName(f.filename)}
                className={`whitespace-nowrap shrink-0 rounded-md px-3 py-1.5 font-mono text-xs font-medium transition-colors ${
                  activeFile?.filename === f.filename
                    ? 'bg-white text-[#0F1F3D] shadow-sm'
                    : 'text-slate-600 hover:text-[#0F1F3D]'
                }`}
              >
                {f.filename}
              </button>
            ))}
          </div>

          {activeFile && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={copyCode}
                className="inline-flex h-8 items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
              >
                {copied ? <Check className="h-3.5 w-3.5 text-teal-700" /> : <Copy className="h-3.5 w-3.5" />}
                {copied ? 'Copied' : 'Copy'}
              </button>
              <button
                type="button"
                onClick={() => downloadFile(activeFile)}
                className="inline-flex h-8 items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
              >
                <Download className="h-3.5 w-3.5" />
                Download
              </button>
            </div>
          )}
        </div>

        {loading ? (
          <div className="p-8 text-center text-xs text-slate-500">Loading Python files...</div>
        ) : activeFile ? (
          <div>
            <p className="border-b border-slate-100 px-4 py-2 text-xs text-slate-500">
              {activeFile.description}
            </p>
            <pre className="max-h-[540px] overflow-auto bg-[#091326] p-4 font-mono text-xs leading-relaxed text-slate-100">
              <code>{activeFile.content}</code>
            </pre>
          </div>
        ) : (
          <div className="p-8 text-center text-xs text-slate-500">No Python files found.</div>
        )}
      </section>
    </div>
  );
}
