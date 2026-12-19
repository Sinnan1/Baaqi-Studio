"use client";

import React, { useState } from "react";
import Link from "next/link";
import FrameCanvas from "@/components/FrameCanvas";
import { FRAME_SIZES, SAMPLE_ARTWORKS, type FrameSkin } from "@/lib/frames";

export default function AdminSkinsPage() {
  const [name, setName] = useState("New Lahore Moulding");
  const [finishTag, setFinishTag] = useState("Antique Gold");
  const [faceWidthMm, setFaceWidthMm] = useState(44);
  const [rabbetDepthMm, setRabbetDepthMm] = useState(18);
  const [filterCss, setFilterCss] = useState("none");
  const [railUrl, setRailUrl] = useState("/skins/antique-bronze-scroll/rail.png");
  const [depthUrl, setDepthUrl] = useState<string | undefined>(
    "/skins/antique-bronze-scroll/depth.png"
  );
  const [copied, setCopied] = useState(false);

  const previewSkin: FrameSkin = {
    id: "preview",
    slug: name.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
    familyId: "custom-preview",
    familyName: name,
    name,
    subtitle: "Previewing uploaded Frame Skin sprites.",
    finishTag,
    renderMode: "miter_rail",
    railUrl,
    depthUrl,
    filterCss,
    faceWidthMm,
    rabbetDepthMm,
    accentHex: "#8f6b29",
  };

  const handleFile = (
    e: React.ChangeEvent<HTMLInputElement>,
    setter: (val: string) => void
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setter(URL.createObjectURL(file));
  };

  const exportConfig = JSON.stringify(
    {
      slug: previewSkin.slug,
      name: previewSkin.name,
      finishTag: previewSkin.finishTag,
      renderMode: "MITER_RAIL",
      faceWidthMm,
      rabbetDepthMm,
      filterCss,
      railUrl: `/skins/${previewSkin.slug}/rail.png`,
      depthUrl: depthUrl ? `/skins/${previewSkin.slug}/depth.png` : null,
    },
    null,
    2
  );

  const copyConfig = () => {
    navigator.clipboard.writeText(exportConfig);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="min-h-screen bg-[#f6f5f1] text-[#141413]">
      <header className="flex items-center justify-between px-6 md:px-10 py-4 border-b border-[#141413]/10 font-sans-ui text-sm bg-white">
        <div className="flex items-center gap-6">
          <Link href="/" className="font-bold tracking-[0.2em] uppercase">
            BAAQI
          </Link>
          <span className="text-[#5b564e]">/ Admin / Frame Skin Maker</span>
        </div>
        <div className="flex items-center gap-6">
          <Link
            href="/admin/inventory"
            className="text-[#5b564e] hover:text-[#141413]"
          >
            Inventory
          </Link>
          <Link href="/studio" className="text-[#5b564e] hover:text-[#141413]">
            Back to Studio
          </Link>
        </div>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-12 min-h-[calc(100vh-57px)]">
        {/* Live Preview */}
        <section className="lg:col-span-7 bg-[#eeebe2] flex flex-col items-center justify-center p-8">
          <div className="relative w-full max-w-[680px] h-[min(70vh,590px)] min-h-[360px]">
            <FrameCanvas
              skin={previewSkin}
              size={FRAME_SIZES[1]}
              orientation="portrait"
              mode="framed"
              artworkSrc={SAMPLE_ARTWORKS[0].src}
              showDepthLight={Boolean(depthUrl)}
              showGlassSheen
            />
          </div>
          <p className="mt-4 font-sans-ui text-xs text-[#5b564e]">
            Live 45° miter test across your uploaded rail sprite + optional depth map
          </p>
        </section>

        {/* Skin Upload Form */}
        <aside className="lg:col-span-5 bg-white border-t lg:border-t-0 lg:border-l border-[#141413]/10 p-6 md:p-8 font-sans-ui space-y-6">
          <div>
            <h1 className="font-serif text-3xl font-bold">Add a Frame Skin</h1>
            <p className="text-sm text-[#5b564e] mt-1">
              Drop in your Nano Banana straight rail sprite (rail.png) and optional grayscale relief map (depth.png) to preview immediately.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <label className="block text-xs font-medium space-y-1">
              <span className="text-[#5b564e]">Moulding Name</span>
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full border border-[#141413]/20 px-3 py-2 text-sm"
              />
            </label>
            <label className="block text-xs font-medium space-y-1">
              <span className="text-[#5b564e]">Finish Tag</span>
              <input
                value={finishTag}
                onChange={(e) => setFinishTag(e.target.value)}
                className="w-full border border-[#141413]/20 px-3 py-2 text-sm"
              />
            </label>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <label className="block p-3 border border-dashed border-[#141413]/30 bg-[#f6f5f1] text-center text-xs cursor-pointer hover:bg-[#ece9e0]">
              <span className="font-semibold block">1. Upload Rail Sprite</span>
              <span className="text-[#5b564e]">Required (horizontal PNG)</span>
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => handleFile(e, setRailUrl)}
              />
            </label>
            <label className="block p-3 border border-dashed border-[#141413]/30 bg-[#f6f5f1] text-center text-xs cursor-pointer hover:bg-[#ece9e0]">
              <span className="font-semibold block">2. Upload Depth Map</span>
              <span className="text-[#5b564e]">Optional (grayscale PNG)</span>
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => handleFile(e, setDepthUrl)}
              />
            </label>
          </div>

          <div className="grid grid-cols-2 gap-4 text-xs">
            <label className="space-y-1">
              <div className="flex justify-between">
                <span className="text-[#5b564e]">Face Width</span>
                <strong>{faceWidthMm} mm</strong>
              </div>
              <input
                type="range"
                min={20}
                max={70}
                value={faceWidthMm}
                onChange={(e) => setFaceWidthMm(Number(e.target.value))}
                className="w-full accent-[#6b1f26]"
              />
            </label>
            <label className="space-y-1">
              <div className="flex justify-between">
                <span className="text-[#5b564e]">Rabbet Depth</span>
                <strong>{rabbetDepthMm} mm</strong>
              </div>
              <input
                type="range"
                min={10}
                max={35}
                value={rabbetDepthMm}
                onChange={(e) => setRabbetDepthMm(Number(e.target.value))}
                className="w-full accent-[#6b1f26]"
              />
            </label>
          </div>

          <label className="block text-xs font-medium space-y-1">
            <span className="text-[#5b564e]">Optional Finish Filter (for recolor variants)</span>
            <input
              value={filterCss}
              onChange={(e) => setFilterCss(e.target.value)}
              className="w-full border border-[#141413]/20 px-3 py-2 text-xs font-mono"
            />
          </label>

          <div className="space-y-2 pt-3 border-t border-[#141413]/10">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-[#5b564e]">
                Catalog JSON Config
              </span>
              <button
                onClick={copyConfig}
                className="min-w-[80px] text-right text-xs font-medium border-b border-[#141413]"
              >
                {copied ? (
                  <span key="copied" className="inline-block">
                    Copied!
                  </span>
                ) : (
                  <span key="copy" className="inline-block">
                    Copy JSON
                  </span>
                )}
              </button>
            </div>
            <pre className="bg-[#141413] text-[#f6f5f1] p-3 h-[216px] text-[11px] overflow-auto leading-relaxed">
              {exportConfig}
            </pre>
          </div>
        </aside>
      </div>
    </div>
  );
}
