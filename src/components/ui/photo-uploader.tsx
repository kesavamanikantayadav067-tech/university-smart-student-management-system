"use client";

import * as React from "react";
import { toast } from "sonner";
import { Camera, Crop, ImagePlus, Trash2, Upload, ZoomIn, ZoomOut } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";

export interface PhotoUploaderProps {
  currentUrl?: string | null;
  category: "ID_PHOTO" | "UNIVERSITY_LOGO" | "UNIVERSITY_HEADER" | "PLATFORM_LOGO";
  studentId?: string;
  label?: string;
  aspectRatio?: number; // 1 for square/logo/ID, 3/4 for portrait, 3 for header banner
  canDelete?: boolean;
  onUploaded: (url: string, fileId: string) => void | Promise<void>;
  onDeleted?: () => void | Promise<void>;
}

export function PhotoUploader({
  currentUrl,
  category,
  studentId,
  label = "Upload Photograph",
  aspectRatio = 1,
  canDelete = true,
  onUploaded,
  onDeleted,
}: PhotoUploaderProps) {
  const fileInputRef = React.useRef<HTMLInputElement>(null);
  const cameraInputRef = React.useRef<HTMLInputElement>(null);
  const videoRef = React.useRef<HTMLVideoElement>(null);

  const [cropOpen, setCropOpen] = React.useState(false);
  const [webcamOpen, setWebcamOpen] = React.useState(false);
  const [rawImageUrl, setRawImageUrl] = React.useState<string | null>(null);
  const [zoom, setZoom] = React.useState(1);
  const [offsetX, setOffsetX] = React.useState(0);
  const [offsetY, setOffsetY] = React.useState(0);
  const [uploading, setUploading] = React.useState(false);
  const [stream, setStream] = React.useState<MediaStream | null>(null);

  const handleFileSelect = (file?: File | null) => {
    if (!file) return;
    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) {
      toast.error("Only PNG, JPEG, or WEBP images are allowed.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      toast.error("Image exceeds 5 MB limit.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setRawImageUrl(String(reader.result));
      setZoom(1);
      setOffsetX(0);
      setOffsetY(0);
      setCropOpen(true);
    };
    reader.readAsDataURL(file);
  };

  const openWebcam = async () => {
    if (!navigator.mediaDevices?.getUserMedia) {
      cameraInputRef.current?.click();
      return;
    }
    try {
      const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user" } });
      setStream(s);
      setWebcamOpen(true);
    } catch {
      cameraInputRef.current?.click();
    }
  };

  React.useEffect(() => {
    if (webcamOpen && stream && videoRef.current) {
      videoRef.current.srcObject = stream;
    }
    return () => {
      if (!webcamOpen && stream) {
        stream.getTracks().forEach((t) => t.stop());
      }
    };
  }, [webcamOpen, stream]);

  const closeWebcam = () => {
    stream?.getTracks().forEach((t) => t.stop());
    setStream(null);
    setWebcamOpen(false);
  };

  const captureFromWebcam = () => {
    const video = videoRef.current;
    if (!video) return;
    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth || 640;
    canvas.height = video.videoHeight || 480;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    setRawImageUrl(canvas.toDataURL("image/jpeg", 0.92));
    closeWebcam();
    setZoom(1);
    setOffsetX(0);
    setOffsetY(0);
    setCropOpen(true);
  };

  const handleCropAndUpload = async () => {
    if (!rawImageUrl) return;
    setUploading(true);
    try {
      const img = new Image();
      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = () => reject(new Error("Invalid image"));
        img.src = rawImageUrl;
      });

      const targetW = aspectRatio > 1.5 ? 900 : 480;
      const targetH = Math.round(targetW / aspectRatio);
      const canvas = document.createElement("canvas");
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("Canvas context unavailable");

      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, targetW, targetH);

      const scale = Math.max(targetW / img.width, targetH / img.height) * zoom;
      const drawW = img.width * scale;
      const drawH = img.height * scale;
      const x = (targetW - drawW) / 2 + offsetX;
      const y = (targetH - drawH) / 2 + offsetY;
      ctx.drawImage(img, x, y, drawW, drawH);

      const mime = category === "UNIVERSITY_LOGO" || category === "PLATFORM_LOGO" ? "image/png" : "image/jpeg";
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, mime, 0.9));
      if (!blob) throw new Error("Failed to encode image");

      const ext = mime === "image/png" ? "png" : "jpg";
      const fd = new FormData();
      fd.append("file", new File([blob], `${category.toLowerCase()}.${ext}`, { type: mime }));
      fd.append("category", category);
      if (studentId) fd.append("studentId", studentId);

      const res = await fetch("/api/uploads", { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Upload failed");

      await onUploaded(data.url, data.id);
      setCropOpen(false);
      setRawImageUrl(null);
      toast.success("Image uploaded and saved!");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setUploading(false);
    }
  };

  const handleDelete = async () => {
    if (!currentUrl) return;
    const match = currentUrl.match(/\/api\/files\/([a-zA-Z0-9_-]+)/);
    try {
      if (match) {
        const res = await fetch(`/api/files/${match[1]}`, { method: "DELETE" });
        if (!res.ok) {
          const data = await res.json();
          throw new Error(data.error || "Delete failed");
        }
      }
      await onDeleted?.();
      toast.success("Image removed.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to remove image");
    }
  };

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-3">
        {currentUrl ? (
          <img
            src={currentUrl}
            alt={label}
            className="h-20 w-20 rounded-xl border border-border object-cover bg-white p-0.5 shadow-xs"
          />
        ) : (
          <div className="flex h-20 w-20 items-center justify-center rounded-xl border border-dashed border-border bg-muted/40 text-muted-foreground">
            <ImagePlus className="h-6 w-6" />
          </div>
        )}

        <div className="flex flex-wrap gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            className="hidden"
            onChange={(e) => handleFileSelect(e.target.files?.[0])}
          />
          <input
            ref={cameraInputRef}
            type="file"
            accept="image/*"
            capture="user"
            className="hidden"
            onChange={(e) => handleFileSelect(e.target.files?.[0])}
          />

          <Button type="button" size="sm" variant="outline" onClick={() => fileInputRef.current?.click()}>
            <Upload className="h-3.5 w-3.5 mr-1.5" /> {currentUrl ? "Replace Photo" : label}
          </Button>
          <Button type="button" size="sm" variant="outline" onClick={openWebcam}>
            <Camera className="h-3.5 w-3.5 mr-1.5" /> Camera
          </Button>
          {currentUrl && canDelete && (
            <Button type="button" size="sm" variant="ghost" className="text-destructive" onClick={handleDelete}>
              <Trash2 className="h-3.5 w-3.5 mr-1" /> Delete
            </Button>
          )}
        </div>
      </div>

      {/* Webcam Dialog */}
      <Dialog open={webcamOpen} onOpenChange={(o) => !o && closeWebcam()}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Capture Photograph from Camera</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <video ref={videoRef} autoPlay playsInline className="w-full rounded-xl bg-black aspect-video object-cover" />
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={closeWebcam}>
                Cancel
              </Button>
              <Button type="button" onClick={captureFromWebcam}>
                <Camera className="h-4 w-4 mr-1.5" /> Capture Frame
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Crop & Resize Dialog */}
      <Dialog open={cropOpen} onOpenChange={(o) => !o && setCropOpen(false)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Crop className="h-4 w-4 text-primary" /> Crop &amp; Resize Image
            </DialogTitle>
          </DialogHeader>
          {rawImageUrl && (
            <div className="space-y-4">
              <div
                className="relative mx-auto overflow-hidden rounded-xl border-2 border-primary/50 bg-muted flex items-center justify-center"
                style={{
                  width: aspectRatio > 1.5 ? "100%" : "240px",
                  height: aspectRatio > 1.5 ? "160px" : `${Math.round(240 / aspectRatio)}px`,
                }}
              >
                <img
                  src={rawImageUrl}
                  alt="Preview crop"
                  style={{
                    transform: `translate(${offsetX}px, ${offsetY}px) scale(${zoom})`,
                  }}
                  className="max-w-none select-none pointer-events-none"
                />
              </div>

              <div className="space-y-2 text-xs">
                <div className="flex items-center justify-between gap-3">
                  <span className="flex items-center gap-1 text-muted-foreground">
                    <ZoomOut className="h-3.5 w-3.5" /> Zoom
                  </span>
                  <input
                    type="range"
                    min={0.5}
                    max={2.5}
                    step={0.05}
                    value={zoom}
                    onChange={(e) => setZoom(Number(e.target.value))}
                    className="flex-1"
                  />
                  <ZoomIn className="h-3.5 w-3.5 text-muted-foreground" />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <label className="space-y-1">
                    <span className="text-muted-foreground">Horizontal Pan</span>
                    <input
                      type="range"
                      min={-120}
                      max={120}
                      value={offsetX}
                      onChange={(e) => setOffsetX(Number(e.target.value))}
                      className="w-full"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-muted-foreground">Vertical Pan</span>
                    <input
                      type="range"
                      min={-120}
                      max={120}
                      value={offsetY}
                      onChange={(e) => setOffsetY(Number(e.target.value))}
                      className="w-full"
                    />
                  </label>
                </div>
              </div>

              <div className="flex justify-end gap-2">
                <Button type="button" variant="outline" onClick={() => setCropOpen(false)}>
                  Cancel
                </Button>
                <Button type="button" onClick={handleCropAndUpload} disabled={uploading}>
                  {uploading ? "Uploading..." : "Crop & Save Image"}
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
