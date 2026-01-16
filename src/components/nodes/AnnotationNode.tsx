"use client";

import { useCallback, useRef } from "react";
import { Handle, Position, NodeProps, Node } from "@xyflow/react";
import { BaseNode } from "./BaseNode";
import { useAnnotationStore } from "@/store/annotationStore";
import { useWorkflowStore } from "@/store/workflowStore";
import { AnnotationNodeData, NanoBananaNodeData } from "@/types";

type AnnotationNodeType = Node<AnnotationNodeData, "annotation">;

export function AnnotationNode({ id, data, selected }: NodeProps<AnnotationNodeType>) {
  const nodeData = data;
  const openModal = useAnnotationStore((state) => state.openModal);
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
        updateNodeData(id, {
          sourceImage: base64,
          outputImage: null,
          annotations: [],
        });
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

  const handleEdit = useCallback(() => {
    const imageToEdit = nodeData.sourceImage || nodeData.outputImage;
    if (!imageToEdit) {
      alert("No image available. Connect an image or load one manually.");
      return;
    }
    openModal(id, imageToEdit, nodeData.annotations);
  }, [id, nodeData, openModal]);

  const handleRemove = useCallback(() => {
    updateNodeData(id, {
      sourceImage: null,
      outputImage: null,
      annotations: [],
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

      // Find incoming edges to this node
      const incomingEdges = edges.filter((e) => e.target === currentId);

      for (const edge of incomingEdges) {
        const sourceNode = nodes.find((n) => n.id === edge.source);
        if (!sourceNode) continue;

        if (sourceNode.type === "nanoBanana") {
          return sourceNode;
        }

        // Continue tracing back
        queue.push(sourceNode.id);
      }
    }

    return null;
  }, [id, nodes, edges]);

  const displayImage = nodeData.outputImage || nodeData.sourceImage;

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

    if (!displayImage) return;

    // 1. Search ALL NanoBanana nodes for matching outputImage (most reliable)
    for (const node of nodes) {
      if (node.type === "nanoBanana") {
        const nbData = node.data as NanoBananaNodeData;
        if (nbData.outputImage === displayImage && nbData.imageHistory?.length) {
          const selectedItem = nbData.imageHistory[nbData.selectedHistoryIndex || 0];
          if (selectedItem) {
            await revealFile(`${generationsPath}/${selectedItem.id}.png`);
            return;
          }
        }
      }
    }

    // 2. Check global history (works if base64 matches exactly)
    const historyMatch = globalImageHistory.find(item => item.image === displayImage);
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
  }, [generationsPath, displayImage, nodes, globalImageHistory, findSourceNanoBananaNode, revealFile]);

  return (
    <BaseNode
      id={id}
      title="Annotate"
      customTitle={nodeData.customTitle}
      comment={nodeData.comment}
      onCustomTitleChange={(title) => updateNodeData(id, { customTitle: title || undefined })}
      onCommentChange={(comment) => updateNodeData(id, { comment: comment || undefined })}
      selected={selected}
    >
      <input
        ref={fileInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        onChange={handleFileChange}
        className="hidden"
      />

      <Handle
        type="target"
        position={Position.Left}
        id="image"
        data-handletype="image"
      />
      <Handle
        type="source"
        position={Position.Right}
        id="image"
        data-handletype="image"
      />

      {displayImage ? (
        <div
          className="relative group cursor-pointer flex-1 flex flex-col min-h-0"
          onClick={handleEdit}
        >
          <img
            src={displayImage}
            alt="Annotated"
            className="w-full flex-1 min-h-0 object-contain rounded"
          />
          <div className="absolute top-1 right-1 flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
            <button
              onClick={(e) => {
                e.stopPropagation();
                handleRevealInFinder();
              }}
              className="w-5 h-5 bg-black/60 hover:bg-neutral-700/80 text-white rounded text-xs flex items-center justify-center"
              title="Reveal in Finder"
            >
              <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M3 7v10a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-6l-2-2H5a2 2 0 00-2 2z" />
              </svg>
            </button>
            <button
              onClick={(e) => {
                e.stopPropagation();
                handleRemove();
              }}
              className="w-5 h-5 bg-black/60 hover:bg-red-600/80 text-white rounded text-xs flex items-center justify-center"
              title="Remove image"
            >
              <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>
          <div className="absolute inset-0 bg-black/0 group-hover:bg-black/10 transition-colors rounded flex items-center justify-center pointer-events-none">
            <span className="text-[10px] font-medium text-white opacity-0 group-hover:opacity-100 transition-opacity bg-black/50 px-2 py-1 rounded">
              {nodeData.annotations.length > 0 ? `Edit (${nodeData.annotations.length})` : "Add annotations"}
            </span>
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
            Drop, click, or connect
          </span>
        </div>
      )}
    </BaseNode>
  );
}
