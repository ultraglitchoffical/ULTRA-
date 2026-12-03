// ULTRASTREAM Centralized Modal Management Context

import React, { createContext, useContext, useState, useCallback, useMemo } from 'react';
import { ContentItem } from '../types/index';

interface ShareModalData {
  title: string;
  url: string;
  overview?: string;
  posterPath?: string | null;
}

interface TrailerModalData {
  videoKey: string;
  title: string;
}

interface PinModalData {
  targetProfileId: string;
  targetProfileName: string;
  title?: string;
  description?: string;
  onVerified: (pin: string) => Promise<boolean | void> | boolean | void;
}

interface ModalContextType {
  quickViewItem: ContentItem | null;
  shareData: ShareModalData | null;
  trailerData: TrailerModalData | null;
  pinData: PinModalData | null;
  openQuickView: (item: ContentItem) => void;
  closeQuickView: () => void;
  openShare: (data: ShareModalData) => void;
  closeShare: () => void;
  openTrailer: (videoKey: string, title: string) => void;
  closeTrailer: () => void;
  openPinModal: (data: PinModalData) => void;
  closePinModal: () => void;
}

const ModalContext = createContext<ModalContextType | undefined>(undefined);

export const ModalProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [quickViewItem, setQuickViewItem] = useState<ContentItem | null>(null);
  const [shareData, setShareData] = useState<ShareModalData | null>(null);
  const [trailerData, setTrailerData] = useState<TrailerModalData | null>(null);
  const [pinData, setPinData] = useState<PinModalData | null>(null);

  const openQuickView = useCallback((item: ContentItem) => setQuickViewItem(item), []);
  const closeQuickView = useCallback(() => setQuickViewItem(null), []);

  const openShare = useCallback((data: ShareModalData) => setShareData(data), []);
  const closeShare = useCallback(() => setShareData(null), []);

  const openTrailer = useCallback((videoKey: string, title: string) => setTrailerData({ videoKey, title }), []);
  const closeTrailer = useCallback(() => setTrailerData(null), []);

  const openPinModal = useCallback((data: PinModalData) => setPinData(data), []);
  const closePinModal = useCallback(() => setPinData(null), []);

  const contextValue = useMemo(
    () => ({
      quickViewItem,
      shareData,
      trailerData,
      pinData,
      openQuickView,
      closeQuickView,
      openShare,
      closeShare,
      openTrailer,
      closeTrailer,
      openPinModal,
      closePinModal
    }),
    [
      quickViewItem,
      shareData,
      trailerData,
      pinData,
      openQuickView,
      closeQuickView,
      openShare,
      closeShare,
      openTrailer,
      closeTrailer,
      openPinModal,
      closePinModal
    ]
  );

  return (
    <ModalContext.Provider value={contextValue}>
      {children}
    </ModalContext.Provider>
  );
};

export const useModal = () => {
  const context = useContext(ModalContext);
  if (!context) {
    throw new Error('useModal must be used within a ModalProvider');
  }
  return context;
};
