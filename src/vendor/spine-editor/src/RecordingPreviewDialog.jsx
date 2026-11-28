import { Button, Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, Loader } from './ui/kit.jsx';
import { Download, Video } from 'lucide-react';

export default function RecordingPreviewDialog({ preview, exporting, onExport, onDownload, onClose }) {
  return (
    <Dialog open={!!preview} onOpenChange={(nextOpen) => { if (!nextOpen) onClose?.(); }}>
      <DialogContent
        className="flex flex-col gap-0 overflow-hidden p-0"
        style={{ width: 'calc(100vw - 2rem)', maxWidth: '860px', maxHeight: '82vh' }}
      >
        <DialogHeader className="border-b border-border px-4 py-3 pr-10">
          <DialogTitle className="text-sm">录制预览</DialogTitle>
        </DialogHeader>
        <div className="flex min-h-0 flex-1 items-center justify-center bg-muted p-4">
          {preview ? (
            <video
              key={preview.fileName}
              src={preview.dataUrl}
              controls
              autoPlay
              className="max-h-[62vh] max-w-full rounded border border-border bg-background"
            />
          ) : null}
        </div>
        <DialogFooter className="flex-row justify-end gap-2 border-t border-border px-4 py-3">
          <Button type="button" onClick={onExport} disabled={!preview || exporting}>
            {exporting ? <Loader className="h-4 w-4" /> : <Video className="h-4 w-4" />}
            导出到画布
          </Button>
          <Button type="button" variant="outline" onClick={onDownload} disabled={!preview || exporting}>
            <Download className="h-4 w-4" />
            下载视频
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
