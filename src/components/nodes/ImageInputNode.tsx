"use client";

import { useCallback, useRef } from "react";
import { Handle, Position, NodeProps, Node } from "@xyflow/react";
import { BaseNode } from "./BaseNode";
import { useWorkflowStore } from "@/store/workflowStore";
import { ImageInputNodeData, NanoBananaNodeData } from "@/types";

type ImageInputNodeType = Node<ImageInputNodeData, "imageInput">;

export function ImageInputNode({ id, data, selected }: NodeProps<ImageInputNodeType>) {
  const nodeData = data;
  const updateNodeData = useWorkflowStore((state) => state.updateNodeData);
  const nodes = useWorkflowStore((state) => state.nodes);
  const edges = useWorkflowStore((state) => state.edges);
  const generationsPath = useWorkflowStore((state) => state.generationsPath);
  const globalImageHistory = useWorkflowStore((state) => state.globalImageHistory);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file) return;

      if (!file.type.match(/^image\/(png|jpeg|webp)$/)) {
        alert("Unsupported format. Use PNG, JPG, or WebP.");
        return;
      }

      if (file.size > 10 * 1024 * 1024) {
        alert("Image too large. Maximum size is 10MB.");
        return;
      }

      const reader = new FileReader();
      reader.onload = (event) => {
        const base64 = event.target?.result as string;
        const img = new Image();
        img.onload = () => {
          updateNodeData(id, {
            image: base64,
            filename: file.name,
            dimensions: { width: img.width, height: img.height },
          });
        };
        img.src = base64;
      };
      reader.readAsDataURL(file);
    },
    [id, updateNodeData]
  );

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      e.stopPropagation();

      const file = e.dataTransfer.files?.[0];
      if (!file) return;

      const dt = new DataTransfer();
      dt.items.add(file);
      if (fileInputRef.current) {
        fileInputRef.current.files = dt.files;
        fileInputRef.current.dispatchEvent(new Event("change", { bubbles: true }));
      }
    },
    []
  );

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
  }, []);

  const handleRemove = useCallback(() => {
    updateNodeData(id, {
      image: null,
      filename: null,
      dimensions: null,
    });
  }, [id, updateNodeData]);

  // Find source NanoBanana node by tracing back through edges
  const findSourceNanoBananaNode = useCallback(() => {
    const visited = new Set<string>();
    const queue = [id];

    while (queue.length > 0) {
      const currentId = queue.shift()!;
      if (visited.has(currentId)) continue;
      visited.add(currentId);

      const incomingEdges = edges.filter((e) => e.target === currentId);

      for (const edge of incomingEdges) {
        const sourceNode = nodes.find((n) => n.id === edge.source);
        if (!sourceNode) continue;

        if (sourceNode.type === "nanoBanana") {
          return sourceNode;
        }

        queue.push(sourceNode.id);
      }
    }

    return null;
  }, [id, nodes, edges]);

  const revealFile = useCallback(async (filePath: string) => {
    try {
      const response = await fetch("/api/reveal-file", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ path: filePath }),
      });
      if (!response.ok) {
        console.error("Failed to reveal file:", await response.text());
      }
    } catch (error) {
      console.error("Error revealing file:", error);
    }
  }, []);

  const handleRevealInFinder = useCallback(async () => {
    if (!generationsPath) {
      alert("No generations folder configured. Set one in Settings to reveal files.");
      return;
    }

    if (!nodeData.image) return;

    // 1. Search ALL NanoBanana nodes for matching outputImage (most reliable)
    for (const node of nodes) {
      if (node.type === "nanoBanana") {
        const nbData = node.data as NanoBananaNodeData;
        if (nbData.outputImage === nodeData.image && nbData.imageHistory?.length) {
          const selectedItem = nbData.imageHistory[nbData.selectedHistoryIndex || 0];
          if (selectedItem) {
            await revealFile(`${generationsPath}/${selectedItem.id}.png`);
            return;
          }
        }
      }
    }

    // 2. Check global history (works if base64 matches exactly)
    const historyMatch = globalImageHistory.find(item => item.image === nodeData.image);
    if (historyMatch) {
      await revealFile(`${generationsPath}/${historyMatch.id}.png`);
      return;
    }

    // 3. Fall back to edge tracing (for connected nodes)
    const sourceNode = findSourceNanoBananaNode();
    if (sourceNode) {
      const nanoBananaData = sourceNode.data as NanoBananaNodeData;
      if (nanoBananaData.imageHistory?.length) {
        const selectedIndex = nanoBananaData.selectedHistoryIndex || 0;
        const imageItem = nanoBananaData.imageHistory[selectedIndex];
        if (imageItem) {
          await revealFile(`${generationsPath}/${imageItem.id}.png`);
          return;
        }
      }
    }

    // 4. Not found
    alert("Cannot reveal: This image wasn't generated by the app, or the source node has been removed.");
  }, [generationsPath, nodeData.image, nodes, globalImageHistory, findSourceNanoBananaNode, revealFile]);

  return (
    <BaseNode
      id={id}
      title="Image"
      customTitle={nodeData.customTitle}
      comment={nodeData.comment}
      onCustomTitleChange={(title) => updateNodeData(id, { customTitle: title || undefined })}
      onCommentChange={(comment) => updateNodeData(id, { comment: comment || undefined })}
      selected={selected}
    >
      {/* Reference input handle for visual links from Split Grid node */}
      <Handle
        type="target"
        position={Position.Left}
        id="reference"
        data-handletype="reference"
        className="!bg-gray-500"
      />

      <input
        ref={fileInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        onChange={handleFileChange}
        className="hidden"
      />

      {nodeData.image ? (
        <div className="relative group flex-1 flex flex-col min-h-0">
          <img
            src={nodeData.image}
            alt={nodeData.filename || "Uploaded image"}
            className="w-full flex-1 min-h-0 object-contain rounded"
          />
          <div className="absolute top-1 right-1 flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
            <button
              onClick={handleRevealInFinder}
              className="w-5 h-5 bg-black/60 hover:bg-neutral-700/80 text-white rounded text-xs flex items-center justify-center"
              title="Reveal in Finder"
            >
              <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M3 7v10a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-6l-2-2H5a2 2 0 00-2 2z" />
              </svg>
            </button>
            <button
              onClick={handleRemove}
              className="w-5 h-5 bg-black/60 hover:bg-red-600/80 text-white rounded text-xs flex items-center justify-center"
              title="Remove image"
            >
              <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>
          <div className="mt-1.5 flex items-center justify-between shrink-0">
            <span className="text-[10px] text-neutral-400 truncate max-w-[120px]">
              {nodeData.filename}
            </span>
            {nodeData.dimensions && (
              <span className="text-[10px] text-neutral-500">
                {nodeData.dimensions.width}x{nodeData.dimensions.height}
              </span>
            )}
          </div>
        </div>
      ) : (
        <div
          onClick={() => fileInputRef.current?.click()}
          onDrop={handleDrop}
          onDragOver={handleDragOver}
          className="w-full flex-1 min-h-[112px] border border-dashed border-neutral-600 rounded flex flex-col items-center justify-center cursor-pointer hover:border-neutral-500 hover:bg-neutral-700/50 transition-colors"
        >
          <svg className="w-5 h-5 text-neutral-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
          </svg>
          <span className="text-[10px] text-neutral-400 mt-1">
            Drop or click
          </span>
        </div>
      )}

      <Handle
        type="source"
        position={Position.Right}
        id="image"
        data-handletype="image"
      />
    </BaseNode>
  );
}
