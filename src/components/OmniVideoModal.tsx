/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { OmniVideoGenerator, GeneratedVideoItem } from './OmniVideoGenerator';
import { X } from 'lucide-react';

export interface OmniVideoModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialPrompt?: string;
  initialAspectRatio?: '16:9' | '9:16';
  initialImageUrl?: string;
  onVideoGenerated?: (item: GeneratedVideoItem) => void;
}

export const OmniVideoModal: React.FC<OmniVideoModalProps> = ({
  isOpen,
  onClose,
  initialPrompt = '',
  initialAspectRatio = '16:9',
  initialImageUrl = '',
  onVideoGenerated
}) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 overflow-y-auto bg-black/75 backdrop-blur-md animate-in fade-in duration-200">
      <div 
        className="relative w-full max-w-5xl max-h-[92vh] overflow-y-auto bg-white dark:bg-neutral-900 rounded-3xl shadow-2xl border border-neutral-200 dark:border-neutral-800 p-1 sm:p-2"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Floating Close Button */}
        <button
          onClick={onClose}
          className="absolute top-4 right-4 z-20 p-2 rounded-full bg-neutral-100 hover:bg-neutral-200 dark:bg-neutral-800 dark:hover:bg-neutral-700 text-neutral-600 dark:text-neutral-300 transition cursor-pointer shadow-sm"
          aria-label="Close OmniRouter Video Generator"
        >
          <X className="h-4 w-4" />
        </button>

        <OmniVideoGenerator
          initialPrompt={initialPrompt}
          initialAspectRatio={initialAspectRatio}
          initialImageUrl={initialImageUrl}
          onVideoGenerated={onVideoGenerated}
          onClose={onClose}
        />
      </div>
    </div>
  );
};

export const VeoVideoModal = OmniVideoModal;
export default OmniVideoModal;
