/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { getFallbackImage, resolveImageUrl } from '../utils/imageFallback';
import {
  Video,
  VideoOff,
  Mic,
  MicOff,
  PhoneOff,
  Monitor,
  MessageSquare,
  ShoppingBag,
  Users,
  ShieldCheck,
  Volume2,
  VolumeX,
  Maximize2,
  Minimize2,
  CheckCircle2,
  X,
  Send,
  LayoutGrid,
  UserCheck,
  RefreshCw,
  Radio,
  Circle,
  Square,
  Mail,
  Film,
  Loader2
} from 'lucide-react';
import { Product, User } from '../types';
import { parseJsonOrNull } from '../utils/safeJson';
import { CallRecordingsPanel, VideoCallRecording } from './CallRecordingsPanel';

interface LiveKitVideoCallModalProps {
  isOpen: boolean;
  onClose: () => void;
  product?: Product | null;
  currentUser?: User | null;
  role?: 'seller' | 'customer';
  roomName?: string;
  callId?: string;
  callTitle?: string;
  onAddToCart?: (product: Product) => void;
}

interface ChatMessage {
  id: string;
  senderName: string;
  role: 'seller' | 'customer';
  text: string;
  time: string;
}

interface RemotePeerInfo {
  peerId: string;
  role: 'seller' | 'customer';
  name: string;
  cameraActive: boolean;
  micActive: boolean;
  screenSharing?: boolean;
}

const RTC_CONFIG: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun2.l.google.com:19302' }
  ]
};

export const LiveKitVideoCallModal: React.FC<LiveKitVideoCallModalProps> = ({
  isOpen,
  onClose,
  product,
  currentUser,
  role = 'customer',
  roomName: customRoomName,
  callId,
  callTitle,
  onAddToCart
}) => {
  const [loading, setLoading] = useState(true);
  const [activeRoomName, setActiveRoomName] = useState<string>('');
  const [callStatus, setCallStatus] = useState<'requested' | 'active' | 'declined' | 'ended'>(
    role === 'seller' ? 'active' : 'requested'
  );
  const [rtcState, setRtcState] = useState<string>('initializing');

  // Layout mode: 'grid' (2-way split) | 'speaker' (Main remote + PiP local) | 'product' (Featured product + dual PiP)
  const [viewLayout, setViewLayout] = useState<'grid' | 'speaker' | 'product'>('grid');
  const [remoteViewMode, setRemoteViewMode] = useState<'camera' | 'product'>('camera');

  // Media Stream States
  const [micActive, setMicActive] = useState(true);
  const [cameraActive, setCameraActive] = useState(true);
  const [remoteMuted, setRemoteMuted] = useState(false);
  const [autoplayBlocked, setAutoplayBlocked] = useState(false);
  const [screenSharing, setScreenSharing] = useState(false);
  const [expandedView, setExpandedView] = useState(false);
  const [showProductSidebar, setShowProductSidebar] = useState(false);
  const [showChatSidebar, setShowChatSidebar] = useState(false);
  const [showRecordingsSidebar, setShowRecordingsSidebar] = useState(false);
  const [cameraMode, setCameraMode] = useState<'webcam' | 'virtual' | 'screen'>('webcam');
  const [cameraNotice, setCameraNotice] = useState<string | null>(null);

  // Temporary Call Recording States
  const [isRecording, setIsRecording] = useState(false);
  const [remoteRecordingBy, setRemoteRecordingBy] = useState<string | null>(null);
  const [recordingDurationSec, setRecordingDurationSec] = useState(0);
  const [isSavingRecording, setIsSavingRecording] = useState(false);
  const [retentionHours, setRetentionHours] = useState<number>(24);
  const [savedRecordings, setSavedRecordings] = useState<VideoCallRecording[]>([]);
  const [recordingNotice, setRecordingNotice] = useState<string | null>(null);

  // Remote peer presence & media state
  const [remotePeer, setRemotePeer] = useState<RemotePeerInfo | null>(null);
  const [connectedUsers, setConnectedUsers] = useState<number>(1);
  const [hasLocalStream, setHasLocalStream] = useState<boolean>(false);
  const [hasRemoteStream, setHasRemoteStream] = useState<boolean>(false);

  // Floating Reactions
  const [reactions, setReactions] = useState<{ id: string; emoji: string; x: number }[]>([]);

  // Call duration
  const [callDurationSec, setCallDurationSec] = useState(0);

  // Live In-Call Chat (server-backed)
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [inputMessage, setInputMessage] = useState('');

  // Stable refs for WebSocket, PeerConnection, and MediaStreams
  const myPeerIdRef = useRef<string>(`${role}_${Math.random().toString(36).substring(2, 9)}`);
  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteVideoRef = useRef<HTMLVideoElement | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const remoteStreamRef = useRef<MediaStream | null>(null);
  const fallbackCanvasIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const wsRef = useRef<WebSocket | null>(null);
  const pcRef = useRef<RTCPeerConnection | null>(null);
  const remotePeerRef = useRef<RemotePeerInfo | null>(null);
  const pendingIceCandidatesRef = useRef<RTCIceCandidateInit[]>([]);
  const makingOfferRef = useRef<boolean>(false);
  const ignoreOfferRef = useRef<boolean>(false);
  const isMountedRef = useRef<boolean>(true);
  const micActiveRef = useRef<boolean>(true);
  const cameraActiveRef = useRef<boolean>(true);
  const screenSharingRef = useRef<boolean>(false);
  const remoteMutedRef = useRef<boolean>(false);

  // Recording refs
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);
  const recordingTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const recordingDrawIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const recordingAudioCtxRef = useRef<AudioContext | null>(null);
  const recordingCompositeStreamRef = useRef<MediaStream | null>(null);
  const recordingDurationRef = useRef<number>(0);
  const recordingMimeTypeRef = useRef<string>('video/webm');

  useEffect(() => {
    micActiveRef.current = micActive;
  }, [micActive]);

  useEffect(() => {
    cameraActiveRef.current = cameraActive;
  }, [cameraActive]);

  useEffect(() => {
    screenSharingRef.current = screenSharing;
  }, [screenSharing]);

  useEffect(() => {
    remoteMutedRef.current = remoteMuted;
    if (remoteVideoRef.current) {
      remoteVideoRef.current.muted = remoteMuted;
    }
  }, [remoteMuted]);

  const sendSignal = useCallback((payload: Record<string, any>) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(payload));
    }
  }, []);

  const stopFallbackCanvasLoop = () => {
    if (fallbackCanvasIntervalRef.current) {
      clearInterval(fallbackCanvasIntervalRef.current);
      fallbackCanvasIntervalRef.current = null;
    }
  };

  const stopMediaStream = useCallback(() => {
    stopFallbackCanvasLoop();
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => track.stop());
      mediaStreamRef.current = null;
      setHasLocalStream(false);
    }
    if (remoteStreamRef.current) {
      remoteStreamRef.current.getTracks().forEach((track) => track.stop());
      remoteStreamRef.current = null;
      setHasRemoteStream(false);
    }
    if (localVideoRef.current) {
      localVideoRef.current.srcObject = null;
    }
    if (remoteVideoRef.current) {
      remoteVideoRef.current.srcObject = null;
    }
  }, []);

  const closePeerConnection = useCallback(() => {
    if (pcRef.current) {
      try {
        pcRef.current.onicecandidate = null;
        pcRef.current.ontrack = null;
        pcRef.current.onnegotiationneeded = null;
        pcRef.current.onconnectionstatechange = null;
        pcRef.current.oniceconnectionstatechange = null;
        pcRef.current.close();
      } catch {}
      pcRef.current = null;
    }
    pendingIceCandidatesRef.current = [];
    makingOfferRef.current = false;
    ignoreOfferRef.current = false;
    if (remoteStreamRef.current) {
      remoteStreamRef.current.getTracks().forEach((t) => t.stop());
      remoteStreamRef.current = null;
    }
    setHasRemoteStream(false);
    if (remoteVideoRef.current) {
      remoteVideoRef.current.srcObject = null;
    }
  }, []);

  const stopRecordingCaptureResources = useCallback(() => {
    if (recordingTimerRef.current) {
      clearInterval(recordingTimerRef.current);
      recordingTimerRef.current = null;
    }
    if (recordingDrawIntervalRef.current) {
      clearInterval(recordingDrawIntervalRef.current);
      recordingDrawIntervalRef.current = null;
    }
    if (recordingCompositeStreamRef.current) {
      recordingCompositeStreamRef.current.getTracks().forEach((t) => {
        try { t.stop(); } catch {}
      });
      recordingCompositeStreamRef.current = null;
    }
    if (recordingAudioCtxRef.current) {
      try { recordingAudioCtxRef.current.close(); } catch {}
      recordingAudioCtxRef.current = null;
    }
  }, []);

  const cleanupCallResources = useCallback(() => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        mediaRecorderRef.current.onstop = null;
        mediaRecorderRef.current.stop();
      } catch {}
    }
    mediaRecorderRef.current = null;
    recordedChunksRef.current = [];
    stopRecordingCaptureResources();
    setIsRecording(false);
    setRemoteRecordingBy(null);
    setRecordingDurationSec(0);

    if (wsRef.current) {
      try {
        if (wsRef.current.readyState === WebSocket.OPEN) {
          wsRef.current.send(JSON.stringify({ type: 'leave' }));
        }
        wsRef.current.close(1000, 'Modal closed');
      } catch {}
      wsRef.current = null;
    }
    closePeerConnection();
    stopMediaStream();
    remotePeerRef.current = null;
    setRemotePeer(null);
    setConnectedUsers(1);
    setRtcState('closed');
  }, [closePeerConnection, stopMediaStream, stopRecordingCaptureResources]);

  // Generate virtual video canvas stream when hardware camera is busy or blocked
  const createFallbackVideoStream = useCallback((titleName: string, subtitleLabel: string) => {
    try {
      stopFallbackCanvasLoop();
      const canvas = document.createElement('canvas');
      canvas.width = 1280;
      canvas.height = 720;
      const ctx = canvas.getContext('2d');
      if (!ctx) return null;

      let frame = 0;
      const drawFrame = () => {
        try {
          frame++;
          const grad = ctx.createLinearGradient(0, 0, 1280, 720);
          if (role === 'seller') {
            grad.addColorStop(0, '#022c22');
            grad.addColorStop(0.5, '#064e3b');
            grad.addColorStop(1, '#09090b');
          } else {
            grad.addColorStop(0, '#172554');
            grad.addColorStop(0.5, '#1e3a8a');
            grad.addColorStop(1, '#09090b');
          }
          ctx.fillStyle = grad;
          ctx.fillRect(0, 0, 1280, 720);

          const pulse = Math.sin(frame * 0.25) * 14;
          ctx.strokeStyle = role === 'seller' ? 'rgba(16, 185, 129, 0.55)' : 'rgba(59, 130, 246, 0.55)';
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.arc(640, 300, 105 + pulse, 0, Math.PI * 2);
          ctx.stroke();

          ctx.fillStyle = '#18181b';
          ctx.beginPath();
          ctx.arc(640, 300, 88, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = '#ffffff';
          ctx.font = 'bold 54px sans-serif';
          ctx.textAlign = 'center';
          const initial = (titleName || role).charAt(0).toUpperCase();
          ctx.fillText(initial, 640, 318);

          ctx.fillStyle = '#ffffff';
          ctx.font = 'bold 34px sans-serif';
          ctx.fillText(titleName, 640, 460);

          ctx.fillStyle = role === 'seller' ? '#34d399' : '#60a5fa';
          ctx.font = 'bold 20px monospace';
          ctx.fillText(subtitleLabel, 640, 505);
        } catch {}
      };

      drawFrame();
      // Interval ensures canvas continues emitting frames even if tab loses focus
      fallbackCanvasIntervalRef.current = setInterval(drawFrame, 120);
      return canvas.captureStream(15);
    } catch {
      return null;
    }
  }, [role]);

  // Helper to attach remote tracks safely & trigger playback
  const attachRemoteStreamToElement = useCallback((stream: MediaStream | null) => {
    if (!stream || !remoteVideoRef.current) return;
    const el = remoteVideoRef.current;
    el.muted = remoteMutedRef.current;
    if (el.srcObject !== stream) {
      el.srcObject = stream;
    }
    el.play()
      .then(() => {
        if (isMountedRef.current) setAutoplayBlocked(false);
      })
      .catch(() => {
        // Retry muted if unmuted autoplay was blocked by browser policy
        el.muted = true;
        el.play().catch(() => {});
        if (isMountedRef.current && !remoteMutedRef.current) {
          setAutoplayBlocked(true);
        }
      });
  }, []);

  // Deterministic Polite Peer WebRTC helper
  const isPolitePeer = useCallback((peerInfo: RemotePeerInfo | null) => {
    if (!peerInfo) return role === 'seller';
    if (peerInfo.role !== role) {
      return role === 'seller';
    }
    return myPeerIdRef.current > peerInfo.peerId;
  }, [role]);

  const sendOfferIfReady = useCallback(async (pc: RTCPeerConnection, targetPeerId?: string) => {
    try {
      if (makingOfferRef.current) return;
      makingOfferRef.current = true;
      const offer = await pc.createOffer();
      if (pc.signalingState !== 'stable') return;
      await pc.setLocalDescription(offer);
      sendSignal({
        type: 'offer',
        targetPeerId: targetPeerId || remotePeerRef.current?.peerId,
        sdp: pc.localDescription
      });
    } catch (err) {
      console.warn('[WebRTC] createOffer warning:', err);
    } finally {
      makingOfferRef.current = false;
    }
  }, [sendSignal]);

  // Push current local audio/video tracks into active RTCPeerConnection & ensure sendrecv direction
  const syncLocalTracksToPeerConnection = useCallback(async () => {
    const pc = pcRef.current;
    const stream = mediaStreamRef.current;
    if (!pc || !stream || pc.signalingState === 'closed') return;

    let needsRenegotiation = false;
    const tracks = stream.getTracks();

    for (const track of tracks) {
      const transceivers = pc.getTransceivers();
      const matchingTransceiver = transceivers.find(
        (t) =>
          t.sender.track?.kind === track.kind ||
          t.receiver.track?.kind === track.kind
      );

      if (matchingTransceiver) {
        if (matchingTransceiver.sender.track !== track) {
          await matchingTransceiver.sender.replaceTrack(track);
        }
        if (
          matchingTransceiver.direction === 'recvonly' ||
          matchingTransceiver.direction === 'inactive'
        ) {
          matchingTransceiver.direction = 'sendrecv';
          needsRenegotiation = true;
        }
      } else {
        pc.addTrack(track, stream);
        needsRenegotiation = true;
      }
    }

    if (needsRenegotiation && remotePeerRef.current) {
      await sendOfferIfReady(pc, remotePeerRef.current.peerId);
    }
  }, [sendOfferIfReady]);

  // Create or return active RTCPeerConnection for remote peer
  const ensurePeerConnection = useCallback((peerInfo: RemotePeerInfo) => {
    remotePeerRef.current = peerInfo;
    setRemotePeer(peerInfo);

    if (pcRef.current && pcRef.current.signalingState !== 'closed') {
      return pcRef.current;
    }

    const pc = new RTCPeerConnection(RTC_CONFIG);
    pcRef.current = pc;
    setRtcState('connecting');

    pc.onicecandidate = (event) => {
      if (event.candidate) {
        sendSignal({
          type: 'ice-candidate',
          targetPeerId: remotePeerRef.current?.peerId,
          candidate: event.candidate.toJSON()
        });
      }
    };

    pc.ontrack = (event) => {
      let incomingStream = remoteStreamRef.current;
      if (event.streams && event.streams[0]) {
        incomingStream = event.streams[0];
      } else {
        if (!incomingStream) {
          incomingStream = new MediaStream();
        }
        if (!incomingStream.getTracks().some((t) => t.id === event.track.id)) {
          incomingStream.addTrack(event.track);
        }
      }

      remoteStreamRef.current = incomingStream;
      if (isMountedRef.current) {
        setHasRemoteStream(true);
      }
      attachRemoteStreamToElement(incomingStream);

      event.track.onunmute = () => {
        if (isMountedRef.current && remoteStreamRef.current) {
          setHasRemoteStream(true);
          attachRemoteStreamToElement(remoteStreamRef.current);
        }
      };
    };

    pc.onnegotiationneeded = async () => {
      if (!remotePeerRef.current) return;
      await sendOfferIfReady(pc, remotePeerRef.current.peerId);
    };

    pc.onconnectionstatechange = () => {
      if (!isMountedRef.current) return;
      setRtcState(pc.connectionState);
      if (pc.connectionState === 'failed') {
        try {
          pc.restartIce();
        } catch {}
      }
    };

    pc.oniceconnectionstatechange = () => {
      if (!isMountedRef.current) return;
      if (pc.iceConnectionState === 'connected' || pc.iceConnectionState === 'completed') {
        setRtcState('connected');
      } else if (pc.iceConnectionState === 'failed') {
        try {
          pc.restartIce();
        } catch {}
      }
    };

    // Attach local tracks immediately if local media already started
    if (mediaStreamRef.current) {
      for (const track of mediaStreamRef.current.getTracks()) {
        pc.addTrack(track, mediaStreamRef.current);
      }
    }

    return pc;
  }, [attachRemoteStreamToElement, sendOfferIfReady, sendSignal]);

  // Acquire local webcam/mic with layered fallbacks (including audio-only + virtual camera when webcam is locked)
  const startLocalCamera = useCallback(async () => {
    const participantName = currentUser?.name || (role === 'seller' ? 'Verified Seller' : 'Valued Customer');
    const hasGetUserMedia = Boolean(
      typeof navigator !== 'undefined' &&
      navigator.mediaDevices &&
      typeof navigator.mediaDevices.getUserMedia === 'function'
    );

    stopFallbackCanvasLoop();
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      mediaStreamRef.current = null;
    }

    let finalStream: MediaStream | null = null;
    let nextMode: 'webcam' | 'virtual' = 'webcam';
    let notice: string | null = null;

    if (hasGetUserMedia) {
      try {
        finalStream = await navigator.mediaDevices.getUserMedia({
          video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: 'user' },
          audio: true
        });
      } catch (primaryErr: any) {
        console.warn('[VideoCall] Full AV capture unavailable, trying video-only:', primaryErr?.name || primaryErr);
        try {
          finalStream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
          notice = 'Microphone unavailable — streaming camera video only.';
        } catch (videoErr: any) {
          const reason =
            videoErr?.name === 'NotReadableError'
              ? 'Webcam busy in another tab/app'
              : videoErr?.name === 'NotAllowedError'
              ? 'Camera permission denied'
              : 'Camera device unavailable';

          // Try preserving real audio while providing virtual video track so peer still sees live status card + hears voice
          let audioStream: MediaStream | null = null;
          try {
            audioStream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
          } catch {}

          const virtualCanvas = createFallbackVideoStream(
            participantName,
            role === 'seller' ? 'SELLER STUDIO (VIRTUAL CAM)' : 'CUSTOMER (VIRTUAL CAM)'
          );
          if (virtualCanvas) {
            if (audioStream) {
              audioStream.getAudioTracks().forEach((t) => virtualCanvas.addTrack(t));
              notice = `${reason} — streaming audio + virtual avatar feed.`;
            } else {
              notice = `${reason} — streaming virtual avatar feed.`;
            }
            finalStream = virtualCanvas;
            nextMode = 'virtual';
          }
        }
      }
    } else {
      finalStream = createFallbackVideoStream(
        participantName,
        role === 'seller' ? 'SELLER STUDIO (VIRTUAL CAM)' : 'CUSTOMER (VIRTUAL CAM)'
      );
      nextMode = 'virtual';
      notice = 'Browser camera API blocked in this frame — streaming virtual feed.';
    }

    if (!isMountedRef.current) {
      finalStream?.getTracks().forEach((t) => t.stop());
      return;
    }

    if (finalStream) {
      // Apply current mute/camera toggle flags
      finalStream.getAudioTracks().forEach((t) => {
        t.enabled = micActiveRef.current;
      });
      finalStream.getVideoTracks().forEach((t) => {
        t.enabled = cameraActiveRef.current;
      });

      mediaStreamRef.current = finalStream;
      setHasLocalStream(true);
      setCameraMode(nextMode);
      setCameraNotice(notice);

      if (localVideoRef.current) {
        if (localVideoRef.current.srcObject !== finalStream) {
          localVideoRef.current.srcObject = finalStream;
        }
        localVideoRef.current.play().catch(() => {});
      }

      // Immediately push tracks into any active RTCPeerConnection
      await syncLocalTracksToPeerConnection();
      sendSignal({
        type: 'media-state',
        cameraActive: cameraActiveRef.current,
        micActive: micActiveRef.current,
        screenSharing: false
      });
    }
  }, [createFallbackVideoStream, currentUser?.name, role, sendSignal, syncLocalTracksToPeerConnection]);

  // Main session lifecycle: Token metadata, local camera, WebSocket signaling, call status
  useEffect(() => {
    isMountedRef.current = true;
    if (!isOpen) {
      cleanupCallResources();
      return;
    }

    const targetRoom = customRoomName || (product?.id ? `consultation_${product.id}` : 'consultation_general');
    setActiveRoomName(targetRoom);
    setLoading(true);
    setCallDurationSec(0);
    setMessages([]);
    setRemotePeer(null);
    remotePeerRef.current = null;
    setConnectedUsers(1);
    setCallStatus(role === 'seller' ? 'active' : 'requested');
    setRtcState('connecting');

    const participantName = currentUser?.name || (role === 'seller' ? 'Verified Seller Host' : 'Valued Customer');
    const participantId =
      role === 'seller'
        ? (currentUser?.id || '')
        : (currentUser?.id || (typeof window !== 'undefined' ? localStorage.getItem('eco_guest_customer_id') || '' : ''));

    const connectSignaling = () => {
      const wsProtocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const wsEndpoint = `${wsProtocol}//${window.location.host}/ws/video-call`;
      const ws = new WebSocket(wsEndpoint);
      wsRef.current = ws;

      ws.onopen = () => {
        if (!isMountedRef.current) return;
        ws.send(JSON.stringify({
          type: 'join',
          roomName: targetRoom,
          peerId: myPeerIdRef.current,
          participantId,
          role,
          name: participantName,
          callId,
          cameraActive: cameraActiveRef.current,
          micActive: micActiveRef.current
        }));
      };

      ws.onmessage = async (event) => {
        if (!isMountedRef.current) return;
        let msg: any;
        try {
          msg = JSON.parse(event.data);
        } catch {
          return;
        }

        if (msg.type === 'room-state') {
          if (Array.isArray(msg.messages)) {
            setMessages(msg.messages);
          }
          if (typeof msg.peerCount === 'number') {
            setConnectedUsers(msg.peerCount);
          }
          const others: RemotePeerInfo[] = Array.isArray(msg.peers) ? msg.peers : [];
          if (others.length > 0) {
            const targetPeer = others.find((p) => p.role !== role) || others[0];
            setCallStatus('active');
            const pc = ensurePeerConnection(targetPeer);
            // Existing peers wait for newcomer or initiate deterministically:
            // Let the peer already in room OR customer send the offer if needed.
            if (!isPolitePeer(targetPeer)) {
              await sendOfferIfReady(pc, targetPeer.peerId);
            }
          }
          return;
        }

        if (msg.type === 'peer-joined' && msg.peer) {
          const joinedPeer: RemotePeerInfo = msg.peer;
          if (joinedPeer.peerId === myPeerIdRef.current) return;
          if (typeof msg.peerCount === 'number') {
            setConnectedUsers(msg.peerCount);
          }
          setCallStatus('active');
          const pc = ensurePeerConnection(joinedPeer);
          // Impolite peer (Customer, or lexicographically smaller peerId) initiates SDP offer
          if (!isPolitePeer(joinedPeer)) {
            await sendOfferIfReady(pc, joinedPeer.peerId);
          }
          return;
        }

        if (msg.type === 'peer-left') {
          if (typeof msg.peerCount === 'number') {
            setConnectedUsers(msg.peerCount);
          }
          if (remotePeerRef.current && msg.peerId === remotePeerRef.current.peerId) {
            remotePeerRef.current = null;
            setRemotePeer(null);
            closePeerConnection();
            setRtcState('waiting');
          }
          return;
        }

        if (msg.type === 'peer-media-state') {
          if (remotePeerRef.current && msg.peerId === remotePeerRef.current.peerId) {
            const updated: RemotePeerInfo = {
              ...remotePeerRef.current,
              cameraActive: Boolean(msg.cameraActive),
              micActive: Boolean(msg.micActive),
              screenSharing: Boolean(msg.screenSharing)
            };
            remotePeerRef.current = updated;
            setRemotePeer(updated);
          }
          return;
        }

        if (msg.type === 'offer' && msg.sdp) {
          const senderPeer: RemotePeerInfo = remotePeerRef.current || {
            peerId: msg.fromPeerId,
            role: msg.fromRole === 'seller' ? 'seller' : 'customer',
            name: msg.fromName || (msg.fromRole === 'seller' ? 'Verified Seller' : 'Customer'),
            cameraActive: true,
            micActive: true
          };
          const pc = ensurePeerConnection(senderPeer);
          const polite = isPolitePeer(senderPeer);

          const offerCollision = makingOfferRef.current || pc.signalingState !== 'stable';
          ignoreOfferRef.current = !polite && offerCollision;
          if (ignoreOfferRef.current) {
            return;
          }

          try {
            await pc.setRemoteDescription(new RTCSessionDescription(msg.sdp));
            // Flush queued ICE candidates that arrived before SDP offer
            while (pendingIceCandidatesRef.current.length > 0) {
              const cand = pendingIceCandidatesRef.current.shift();
              if (cand) {
                await pc.addIceCandidate(new RTCIceCandidate(cand)).catch(() => {});
              }
            }
            // Ensure all our current local tracks are included before answering
            if (mediaStreamRef.current) {
              for (const track of mediaStreamRef.current.getTracks()) {
                const existingTransceiver = pc.getTransceivers().find(
                  (t) =>
                    t.sender.track?.kind === track.kind ||
                    t.receiver.track?.kind === track.kind
                );
                if (existingTransceiver) {
                  if (existingTransceiver.sender.track !== track) {
                    await existingTransceiver.sender.replaceTrack(track);
                  }
                  if (existingTransceiver.direction !== 'sendrecv') {
                    existingTransceiver.direction = 'sendrecv';
                  }
                } else {
                  pc.addTrack(track, mediaStreamRef.current);
                }
              }
            }
            const answer = await pc.createAnswer();
            await pc.setLocalDescription(answer);
            sendSignal({
              type: 'answer',
              targetPeerId: msg.fromPeerId,
              sdp: pc.localDescription
            });
          } catch (err) {
            console.warn('[WebRTC] Handling incoming offer warning:', err);
          }
          return;
        }

        if (msg.type === 'answer' && msg.sdp) {
          const pc = pcRef.current;
          if (!pc) return;
          try {
            await pc.setRemoteDescription(new RTCSessionDescription(msg.sdp));
            while (pendingIceCandidatesRef.current.length > 0) {
              const cand = pendingIceCandidatesRef.current.shift();
              if (cand) {
                await pc.addIceCandidate(new RTCIceCandidate(cand)).catch(() => {});
              }
            }
          } catch (err) {
            console.warn('[WebRTC] Handling incoming answer warning:', err);
          }
          return;
        }

        if (msg.type === 'ice-candidate' && msg.candidate) {
          const pc = pcRef.current;
          if (!pc || !pc.remoteDescription) {
            pendingIceCandidatesRef.current.push(msg.candidate);
          } else {
            try {
              await pc.addIceCandidate(new RTCIceCandidate(msg.candidate));
            } catch (err) {
              if (!ignoreOfferRef.current) {
                console.warn('[WebRTC] addIceCandidate warning:', err);
              }
            }
          }
          return;
        }

        if (msg.type === 'chat' && msg.message) {
          setMessages((prev) => {
            if (prev.some((m) => m.id === msg.message.id)) return prev;
            return [...prev, msg.message];
          });
          return;
        }

        if (msg.type === 'reaction' && msg.emoji) {
          const id = msg.id || Math.random().toString(36).substring(2, 9);
          const x = typeof msg.x === 'number' ? msg.x : Math.floor(Math.random() * 60) + 20;
          setReactions((prev) => [...prev, { id, emoji: msg.emoji, x }]);
          setTimeout(() => {
            if (isMountedRef.current) {
              setReactions((prev) => prev.filter((r) => r.id !== id));
            }
          }, 3000);
          return;
        }

        if (msg.type === 'peer-recording-state') {
          setRemoteRecordingBy(msg.isRecording ? (msg.byName || (msg.byRole === 'seller' ? 'Seller' : 'Customer')) : null);
          return;
        }

        if (msg.type === 'call-ended') {
          setCallStatus('ended');
          closePeerConnection();
          return;
        }

        if (msg.type === 'error') {
          setCameraNotice(msg.message || 'Not authorized to join this private video call.');
          setCallStatus('declined');
          closePeerConnection();
        }
      };

      ws.onclose = () => {
        if (isMountedRef.current) {
          setRtcState((prev) => (prev === 'connected' ? 'disconnected' : prev));
        }
      };
    };

    const initCallSession = async () => {
      let authorized = true;
      try {
        const res = await fetch('/api/livekit/token', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            roomName: targetRoom,
            participantName,
            participantId,
            callId,
            identity: myPeerIdRef.current,
            role,
            productId: product?.id
          })
        });
        if (!res.ok) {
          const errData = await parseJsonOrNull<any>(res);
          authorized = false;
          if (isMountedRef.current) {
            setCameraNotice(errData?.message || 'Only the product seller and requesting buyer can join this video call.');
            setCallStatus('declined');
          }
        }
      } catch (err) {
        console.warn('Video call metadata notice:', err);
      } finally {
        if (isMountedRef.current) {
          setLoading(false);
          if (authorized) {
            connectSignaling();
            startLocalCamera();
            if (participantId) {
              const recQuery = callId
                ? `/api/livekit/recordings?actorId=${encodeURIComponent(participantId)}&callId=${encodeURIComponent(callId)}`
                : `/api/livekit/recordings?actorId=${encodeURIComponent(participantId)}`;
              fetch(recQuery)
                .then((r) => (r.ok ? parseJsonOrNull<VideoCallRecording[]>(r) : null))
                .then((recs) => {
                  if (isMountedRef.current && Array.isArray(recs)) {
                    setSavedRecordings(recs);
                  }
                })
                .catch(() => {});
            }
          }
        }
      }
    };

    initCallSession();

    const timerInterval = setInterval(() => {
      setCallDurationSec((prev) => prev + 1);
    }, 1000);

    return () => {
      isMountedRef.current = false;
      clearInterval(timerInterval);
      cleanupCallResources();
    };
  }, [isOpen, customRoomName, product?.id, role, callId, currentUser?.id]);

  // Poll REST call status as backup (e.g. if seller explicitly declined from notification banner)
  useEffect(() => {
    if (!isOpen || !activeRoomName) return;
    let active = true;
    const participantId =
      role === 'seller'
        ? (currentUser?.id || '')
        : (currentUser?.id || (typeof window !== 'undefined' ? localStorage.getItem('eco_guest_customer_id') || '' : ''));

    const checkCallStatus = async () => {
      try {
        const queryUrl = callId
          ? `/api/livekit/calls?callId=${encodeURIComponent(callId)}&participantId=${encodeURIComponent(participantId)}`
          : `/api/livekit/calls?roomName=${encodeURIComponent(activeRoomName)}&participantId=${encodeURIComponent(participantId)}`;
        const res = await fetch(queryUrl);
        if (res.ok && active) {
          const calls = await parseJsonOrNull<any[]>(res);
          if (Array.isArray(calls) && calls.length > 0) {
            const st = calls[0].status;
            if (st === 'declined' || st === 'ended') {
              setCallStatus(st);
            } else if (st === 'active' && remotePeerRef.current) {
              setCallStatus('active');
            }
          }
        }
      } catch {}
    };

    const interval = setInterval(checkCallStatus, 3000);
    return () => {
      active = false;
      clearInterval(interval);
    };
  }, [isOpen, activeRoomName, callId]);

  // Callback refs to keep video tags attached across Grid / Speaker / Spotlight layout switches
  const setLocalVideoRef = useCallback((node: HTMLVideoElement | null) => {
    localVideoRef.current = node;
    const activeStream = mediaStreamRef.current;
    if (node && activeStream) {
      if (node.srcObject !== activeStream) {
        node.srcObject = activeStream;
      }
      node.play().catch(() => {});
    }
  }, []);

  const setRemoteVideoRef = useCallback((node: HTMLVideoElement | null) => {
    remoteVideoRef.current = node;
    if (node) {
      node.muted = remoteMutedRef.current;
      const activeStream = remoteStreamRef.current;
      if (activeStream) {
        if (node.srcObject !== activeStream) {
          node.srcObject = activeStream;
        }
        node.play().catch(() => {
          node.muted = true;
          node.play().catch(() => {});
          if (isMountedRef.current && !remoteMutedRef.current) {
            setAutoplayBlocked(true);
          }
        });
      }
    }
  }, []);

  // Re-attach video streams on layout / toggle changes
  useEffect(() => {
    if (!isOpen) return;
    if (cameraActive && localVideoRef.current && mediaStreamRef.current) {
      if (localVideoRef.current.srcObject !== mediaStreamRef.current) {
        localVideoRef.current.srcObject = mediaStreamRef.current;
      }
      localVideoRef.current.play().catch(() => {});
    }
    if (remoteVideoRef.current && remoteStreamRef.current) {
      attachRemoteStreamToElement(remoteStreamRef.current);
    }
  }, [cameraActive, loading, isOpen, viewLayout, remoteViewMode, hasLocalStream, hasRemoteStream, attachRemoteStreamToElement]);

  const toggleMic = () => {
    const next = !micActive;
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getAudioTracks().forEach((track) => {
        track.enabled = next;
      });
    }
    setMicActive(next);
    sendSignal({
      type: 'media-state',
      cameraActive,
      micActive: next,
      screenSharing
    });
  };

  const toggleCamera = () => {
    const next = !cameraActive;
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getVideoTracks().forEach((track) => {
        track.enabled = next;
      });
    }
    setCameraActive(next);
    sendSignal({
      type: 'media-state',
      cameraActive: next,
      micActive,
      screenSharing
    });
  };

  const toggleRemoteAudio = () => {
    const nextMuted = !remoteMuted;
    setRemoteMuted(nextMuted);
    setAutoplayBlocked(false);
    if (remoteVideoRef.current) {
      remoteVideoRef.current.muted = nextMuted;
      remoteVideoRef.current.play().catch(() => {});
    }
  };

  const toggleScreenShare = async () => {
    if (!screenSharing) {
      try {
        if (!navigator?.mediaDevices?.getDisplayMedia) {
          setCameraNotice('Screen sharing is not supported in this browser.');
          return;
        }
        const displayStream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false });
        const screenTrack = displayStream.getVideoTracks()[0];

        // Keep existing microphone audio track alongside screen video
        const currentAudioTracks = mediaStreamRef.current?.getAudioTracks() || [];
        const combinedStream = new MediaStream([screenTrack, ...currentAudioTracks]);

        // Stop previous video tracks only
        mediaStreamRef.current?.getVideoTracks().forEach((t) => t.stop());
        stopFallbackCanvasLoop();

        screenTrack.onended = () => {
          setScreenSharing(false);
          startLocalCamera();
        };

        mediaStreamRef.current = combinedStream;
        setHasLocalStream(true);
        setCameraMode('screen' as any);
        setCameraActive(true);
        setScreenSharing(true);

        if (localVideoRef.current) {
          localVideoRef.current.srcObject = combinedStream;
          localVideoRef.current.play().catch(() => {});
        }

        await syncLocalTracksToPeerConnection();
        sendSignal({
          type: 'media-state',
          cameraActive: true,
          micActive: micActiveRef.current,
          screenSharing: true
        });
      } catch (err) {
        console.warn('Screen share canceled or failed:', err);
      }
    } else {
      setScreenSharing(false);
      await startLocalCamera();
    }
  };

  const triggerReaction = (emoji: string) => {
    sendSignal({ type: 'reaction', emoji });
  };

  const handleSendMessage = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = inputMessage.trim();
    if (!trimmed) return;
    sendSignal({ type: 'chat', text: trimmed });
    setInputMessage('');
  };

  const getParticipantId = useCallback(() => {
    return role === 'seller'
      ? (currentUser?.id || '')
      : (currentUser?.id || (typeof window !== 'undefined' ? localStorage.getItem('eco_guest_customer_id') || '' : ''));
  }, [currentUser?.id, role]);

  const startCallRecording = useCallback(async () => {
    if (isRecording || isSavingRecording) return;
    if (typeof MediaRecorder === 'undefined') {
      setRecordingNotice('Video recording is not supported in this browser.');
      return;
    }
    if (callStatus === 'declined' || callStatus === 'ended') {
      setRecordingNotice('Cannot record after the call has ended.');
      return;
    }

    try {
      setRecordingNotice(null);
      const canvas = document.createElement('canvas');
      canvas.width = 1280;
      canvas.height = 720;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        setRecordingNotice('Unable to initialize recording canvas.');
        return;
      }

      const drawTile = (
        videoEl: HTMLVideoElement | null,
        hasVideo: boolean,
        x: number,
        y: number,
        w: number,
        h: number,
        label: string
      ) => {
        ctx.fillStyle = '#111827';
        ctx.fillRect(x, y, w, h);
        if (videoEl && hasVideo && videoEl.readyState >= 2 && videoEl.videoWidth > 0) {
          const vw = videoEl.videoWidth;
          const vh = videoEl.videoHeight;
          const scale = Math.max(w / vw, h / vh);
          const sw = w / scale;
          const sh = h / scale;
          const sx = (vw - sw) / 2;
          const sy = (vh - sh) / 2;
          try {
            ctx.drawImage(videoEl, sx, sy, sw, sh, x, y, w, h);
          } catch {}
        } else {
          ctx.fillStyle = '#1f2937';
          ctx.beginPath();
          ctx.arc(x + w / 2, y + h / 2 - 20, 48, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#ffffff';
          ctx.font = 'bold 34px sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText((label || '?').charAt(0).toUpperCase(), x + w / 2, y + h / 2 - 8);
        }

        ctx.fillStyle = 'rgba(0,0,0,0.68)';
        ctx.fillRect(x + 12, y + h - 42, Math.min(w - 24, 340), 30);
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 15px sans-serif';
        ctx.textAlign = 'left';
        ctx.fillText(label, x + 22, y + h - 22);
      };

      const renderCompositeFrame = () => {
        ctx.fillStyle = '#09090b';
        ctx.fillRect(0, 0, 1280, 720);

        ctx.fillStyle = '#dc2626';
        ctx.beginPath();
        ctx.arc(32, 34, 7, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#f4f4f5';
        ctx.font = 'bold 16px sans-serif';
        ctx.textAlign = 'left';
        ctx.fillText(`REC • ${product?.name || '1-on-1 Consultation'}`, 48, 40);
        ctx.fillStyle = '#a1a1aa';
        ctx.font = '14px monospace';
        ctx.textAlign = 'right';
        ctx.fillText(new Date().toLocaleTimeString(), 1256, 40);

        const localLabel = `You (${role === 'seller' ? 'Seller' : 'Customer'})`;
        const peerLabel = remotePeerRef.current?.name
          ? `${remotePeerRef.current.name} (${remotePeerRef.current.role === 'seller' ? 'Seller' : 'Customer'})`
          : role === 'customer'
          ? 'Seller Studio'
          : 'Customer';

        drawTile(
          remoteVideoRef.current,
          Boolean(remotePeerRef.current && remoteStreamRef.current && remotePeerRef.current.cameraActive !== false),
          20,
          64,
          610,
          620,
          peerLabel
        );
        drawTile(
          localVideoRef.current,
          Boolean(mediaStreamRef.current && cameraActiveRef.current),
          650,
          64,
          610,
          620,
          localLabel
        );
      };

      renderCompositeFrame();
      recordingDrawIntervalRef.current = setInterval(renderCompositeFrame, 66);

      const canvasStream = canvas.captureStream(15);
      const tracks: MediaStreamTrack[] = [...canvasStream.getVideoTracks()];

      try {
        const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
        if (AudioCtx) {
          const audioCtx = new AudioCtx();
          recordingAudioCtxRef.current = audioCtx;
          const dest = audioCtx.createMediaStreamDestination();
          let audioSources = 0;

          if (mediaStreamRef.current && mediaStreamRef.current.getAudioTracks().length > 0) {
            const localAudioOnly = new MediaStream(mediaStreamRef.current.getAudioTracks());
            audioCtx.createMediaStreamSource(localAudioOnly).connect(dest);
            audioSources++;
          }
          if (remoteStreamRef.current && remoteStreamRef.current.getAudioTracks().length > 0) {
            const remoteAudioOnly = new MediaStream(remoteStreamRef.current.getAudioTracks());
            audioCtx.createMediaStreamSource(remoteAudioOnly).connect(dest);
            audioSources++;
          }
          if (audioSources > 0) {
            dest.stream.getAudioTracks().forEach((t) => tracks.push(t));
          }
        }
      } catch (audioErr) {
        console.warn('[Recording] Audio mix fallback to video-only:', audioErr);
      }

      const compositeStream = new MediaStream(tracks);
      recordingCompositeStreamRef.current = compositeStream;

      const mimeCandidates = [
        'video/webm;codecs=vp9,opus',
        'video/webm;codecs=vp8,opus',
        'video/webm',
        'video/mp4'
      ];
      const chosenMime = mimeCandidates.find((m) => MediaRecorder.isTypeSupported(m)) || '';
      recordingMimeTypeRef.current = (chosenMime || 'video/webm').split(';')[0];

      const recorder = chosenMime
        ? new MediaRecorder(compositeStream, { mimeType: chosenMime, videoBitsPerSecond: 1_200_000 })
        : new MediaRecorder(compositeStream, { videoBitsPerSecond: 1_200_000 });

      recordedChunksRef.current = [];
      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) {
          recordedChunksRef.current.push(e.data);
        }
      };

      mediaRecorderRef.current = recorder;
      recordingDurationRef.current = 0;
      setRecordingDurationSec(0);
      setIsRecording(true);
      sendSignal({ type: 'recording-state', isRecording: true });

      recordingTimerRef.current = setInterval(() => {
        recordingDurationRef.current += 1;
        setRecordingDurationSec((prev) => prev + 1);
      }, 1000);

      recorder.start(1000);
    } catch (err: any) {
      console.error('[Recording] Start failed:', err);
      stopRecordingCaptureResources();
      setIsRecording(false);
      setRecordingNotice(err?.message || 'Unable to start call recording.');
    }
  }, [callStatus, isRecording, isSavingRecording, product?.name, role, sendSignal, stopRecordingCaptureResources]);

  const stopCallRecording = useCallback(async (): Promise<VideoCallRecording | null> => {
    const recorder = mediaRecorderRef.current;
    if (!recorder || recorder.state === 'inactive') {
      setIsRecording(false);
      stopRecordingCaptureResources();
      return null;
    }

    const durationToSave = Math.max(1, recordingDurationRef.current);
    const mimeType = recordingMimeTypeRef.current || 'video/webm';

    setIsRecording(false);
    setIsSavingRecording(true);
    sendSignal({ type: 'recording-state', isRecording: false });

    const blob = await new Promise<Blob>((resolve) => {
      recorder.onstop = () => {
        resolve(new Blob(recordedChunksRef.current, { type: mimeType }));
      };
      try {
        recorder.stop();
      } catch {
        resolve(new Blob(recordedChunksRef.current, { type: mimeType }));
      }
    });

    mediaRecorderRef.current = null;
    recordedChunksRef.current = [];
    stopRecordingCaptureResources();

    if (!blob || blob.size === 0) {
      setIsSavingRecording(false);
      setRecordingNotice('Recording captured 0 bytes — try recording for at least 1–2 seconds.');
      return null;
    }

    try {
      const actorId = getParticipantId();
      const res = await fetch('/api/livekit/recordings', {
        method: 'POST',
        headers: {
          'Content-Type': mimeType,
          'x-call-id': callId || '',
          'x-room-name': activeRoomName || '',
          'x-actor-id': actorId,
          'x-actor-role': role,
          'x-duration-sec': String(durationToSave),
          'x-retention-hours': String(retentionHours)
        },
        body: blob
      });

      const data = await parseJsonOrNull<VideoCallRecording & { message?: string }>(res);
      if (!res.ok || !data?.id) {
        if (isMountedRef.current) {
          setRecordingNotice(data?.message || 'Failed to save temporary call recording.');
        }
        return null;
      }

      if (isMountedRef.current) {
        setSavedRecordings((prev) => [data, ...prev.filter((r) => r.id !== data.id)]);
        setShowRecordingsSidebar(true);
        setShowChatSidebar(false);
        setShowProductSidebar(false);
        setRecordingNotice(`Recording saved temporarily for ${retentionHours}h. Send it to Seller or Customer Mail ID from the Recordings panel.`);
      }
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('call-recording-saved', { detail: data }));
      }
      return data;
    } catch (err: any) {
      if (isMountedRef.current) {
        setRecordingNotice(err?.message || 'Network error while saving recording.');
      }
      return null;
    } finally {
      if (isMountedRef.current) {
        setIsSavingRecording(false);
      }
    }
  }, [activeRoomName, callId, getParticipantId, retentionHours, role, sendSignal, stopRecordingCaptureResources]);

  const handleEndCall = async () => {
    if (isRecording) {
      await stopCallRecording();
    }
    const participantId = getParticipantId();
    sendSignal({ type: 'end-call', callId });
    if (callId) {
      fetch(`/api/livekit/calls/${callId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'ended', actorId: participantId })
      }).catch(() => {});
    }
    cleanupCallResources();
    onClose();
  };

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  if (!isOpen) return null;

  const remoteName = remotePeer?.name
    || (role === 'customer'
      ? 'Seller (Verified Studio Host)'
      : (callTitle ? callTitle.replace(/^(1-on-1 Consultation|Live Consultation): /i, '') : 'Customer'));

  const isRemoteCameraShowing = Boolean(
    remotePeer && remotePeer.cameraActive !== false && hasRemoteStream
  );

  const renderRemoteStageContent = (compact = false) => (
    <div className="w-full h-full relative bg-neutral-950 flex items-center justify-center overflow-hidden">
      {/* Always keep <video> mounted while in room so incoming WebRTC stream + audio never drop */}
      <video
        ref={setRemoteVideoRef}
        autoPlay
        playsInline
        className={`w-full h-full object-cover transition-opacity duration-200 ${
          isRemoteCameraShowing ? 'opacity-100' : 'opacity-0'
        }`}
      />

      {!remotePeer ? (
        <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center bg-gradient-to-br from-neutral-900 via-neutral-950 to-black space-y-3">
          <div className="relative flex items-center justify-center w-16 h-16">
            <div className="absolute inset-0 rounded-full bg-emerald-500/20 animate-ping" />
            <div className="w-14 h-14 rounded-full bg-neutral-900 border border-emerald-500/40 flex items-center justify-center text-emerald-400">
              <Radio className="w-6 h-6 animate-pulse" />
            </div>
          </div>
          <div className="space-y-1 max-w-xs">
            <p className={`${compact ? 'text-xs' : 'text-sm'} font-bold text-white`}>
              {callStatus === 'ended'
                ? 'Call Session Ended'
                : callStatus === 'declined'
                ? (cameraNotice ? 'Call Access Restricted' : 'Seller Currently Busy')
                : `Waiting for ${role === 'customer' ? 'Seller' : 'Customer'} to join...`}
            </p>
            {!compact && (
              <p className="text-[11px] text-neutral-400 leading-relaxed">
                {callStatus === 'declined' && cameraNotice
                  ? cameraNotice
                  : role === 'customer'
                  ? 'Live invitation sent to the Seller Studio. Their live camera feed will appear here as soon as they answer.'
                  : 'Waiting for the customer to connect to this WebRTC video room.'}
              </p>
            )}
          </div>
        </div>
      ) : !remotePeer.cameraActive ? (
        <div className="absolute inset-0 flex flex-col items-center justify-center p-4 text-center bg-neutral-900/95 space-y-2">
          <div className="w-14 h-14 rounded-full bg-neutral-800 border border-neutral-700 flex items-center justify-center text-neutral-400">
            <VideoOff className="w-6 h-6" />
          </div>
          <p className="text-xs font-bold text-white">{remoteName}</p>
          <p className="text-[11px] text-neutral-400">Camera turned off</p>
        </div>
      ) : !hasRemoteStream ? (
        <div className="absolute inset-0 flex flex-col items-center justify-center p-4 text-center bg-neutral-950/90 space-y-2">
          <div className="w-8 h-8 border-2 border-emerald-500 border-t-transparent rounded-full animate-spin" />
          <p className="text-xs font-semibold text-neutral-300">
            Connecting {role === 'customer' ? "Seller's" : "Customer's"} live video...
          </p>
        </div>
      ) : null}

      {autoplayBlocked && remotePeer && !remoteMuted && (
        <button
          type="button"
          onClick={() => {
            setAutoplayBlocked(false);
            if (remoteVideoRef.current) {
              remoteVideoRef.current.muted = false;
              remoteVideoRef.current.play().catch(() => {});
            }
          }}
          className="absolute bottom-12 right-3 z-30 px-3 py-1.5 bg-amber-500 hover:bg-amber-400 text-neutral-950 font-bold text-xs rounded-xl shadow-lg flex items-center gap-1.5 cursor-pointer"
        >
          <Volume2 className="w-3.5 h-3.5" />
          <span>Click to Enable Audio</span>
        </button>
      )}
    </div>
  );

  return (
    <div className={`fixed inset-0 z-50 bg-black/90 backdrop-blur-md flex items-center justify-center p-2 sm:p-4 transition-all ${expandedView ? 'p-0' : ''}`}>

      {/* FLOATING IN-CALL REACTIONS */}
      <div className="absolute inset-0 pointer-events-none z-50 overflow-hidden">
        {reactions.map((r) => (
          <div
            key={r.id}
            className="absolute bottom-20 text-3xl sm:text-4xl transition-all duration-1000 opacity-90 drop-shadow-xl"
            style={{ left: `${r.x}%`, animation: 'floatUp 3s ease-out forwards' }}
          >
            {r.emoji}
          </div>
        ))}
      </div>

      <style>{`
        @keyframes floatUp {
          0% { transform: translateY(0) scale(0.8); opacity: 1; }
          50% { transform: translateY(-200px) scale(1.3); opacity: 0.9; }
          100% { transform: translateY(-400px) scale(1); opacity: 0; }
        }
      `}</style>

      {/* MODAL CONTAINER */}
      <div className={`bg-neutral-950 border border-neutral-800 text-white rounded-2xl shadow-2xl overflow-hidden flex flex-col w-full h-full max-w-7xl max-h-[92vh] ${expandedView ? 'max-w-none max-h-none rounded-none border-none' : ''}`}>

        {/* TOP HEADER & LAYOUT CONTROLS */}
        <div className="px-4 py-3 bg-neutral-900 border-b border-neutral-800 flex items-center justify-between shrink-0 gap-2">
          <div className="flex items-center gap-3 min-w-0">
            <div className={`px-2.5 py-1 rounded-full flex items-center gap-1.5 text-xs font-bold border shrink-0 ${
              remotePeer && rtcState === 'connected'
                ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400'
                : 'bg-amber-500/10 border-amber-500/30 text-amber-300'
            }`}>
              <span className={`w-2 h-2 rounded-full ${
                remotePeer && rtcState === 'connected' ? 'bg-emerald-500 animate-ping' : 'bg-amber-400 animate-pulse'
              }`} />
              <span className="hidden sm:inline">2-WAY WEBRTC VIDEO</span>
              <span className="sm:hidden">LIVE VIDEO</span>
            </div>
            <div className="min-w-0">
              <h3 className="text-xs sm:text-sm font-bold text-white truncate">
                {callTitle || (role === 'seller' ? `Live Studio: ${product?.name || 'Customer Consultation'}` : `1-on-1 Video Call with Seller`)}
              </h3>
              <p className="text-[10px] text-neutral-400 font-mono hidden sm:block truncate">
                Room: {activeRoomName || 'video-room'} • Duration: {formatTime(callDurationSec)} • Link: {rtcState}
              </p>
            </div>
          </div>

          {/* LAYOUT SWITCHER */}
          <div className="flex items-center gap-1 bg-neutral-950 p-1 rounded-xl border border-neutral-800 shrink-0">
            <button
              onClick={() => setViewLayout('grid')}
              className={`px-2.5 py-1 rounded-lg text-xs font-bold transition flex items-center gap-1 cursor-pointer ${
                viewLayout === 'grid'
                  ? 'bg-emerald-600 text-white shadow-sm'
                  : 'text-neutral-400 hover:text-white'
              }`}
              title="2-Way Grid View (Equal Split)"
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              <span className="hidden md:inline">Grid (2-Way)</span>
            </button>

            <button
              onClick={() => setViewLayout('speaker')}
              className={`px-2.5 py-1 rounded-lg text-xs font-bold transition flex items-center gap-1 cursor-pointer ${
                viewLayout === 'speaker'
                  ? 'bg-emerald-600 text-white shadow-sm'
                  : 'text-neutral-400 hover:text-white'
              }`}
              title="Active Speaker View"
            >
              <UserCheck className="w-3.5 h-3.5" />
              <span className="hidden md:inline">Speaker</span>
            </button>

            {product && (
              <button
                onClick={() => setViewLayout('product')}
                className={`px-2.5 py-1 rounded-lg text-xs font-bold transition flex items-center gap-1 cursor-pointer ${
                  viewLayout === 'product'
                    ? 'bg-amber-600 text-white shadow-sm'
                    : 'text-neutral-400 hover:text-white'
                }`}
                title="Product Spotlight Mode"
              >
                <ShoppingBag className="w-3.5 h-3.5" />
                <span className="hidden md:inline">Spotlight</span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {(isRecording || remoteRecordingBy) && (
              <div className="px-2.5 py-1 rounded-lg bg-red-600/20 border border-red-500/40 text-red-300 text-[11px] font-bold flex items-center gap-1.5 animate-pulse">
                <span className="w-2 h-2 rounded-full bg-red-500" />
                <span>
                  {isRecording
                    ? `REC ${formatTime(recordingDurationSec)}`
                    : `${remoteRecordingBy} Recording`}
                </span>
              </div>
            )}

            <div className="hidden sm:flex items-center gap-1.5 px-2.5 py-1 bg-neutral-800 rounded-lg text-xs font-semibold text-neutral-300 border border-neutral-700">
              <Users className="h-3.5 w-3.5 text-emerald-400" />
              <span>{connectedUsers} Connected</span>
            </div>

            <button
              onClick={() => setExpandedView(!expandedView)}
              className="p-2 text-neutral-400 hover:text-white rounded-lg hover:bg-neutral-800 transition cursor-pointer"
              title={expandedView ? 'Exit Fullscreen' : 'Fullscreen'}
            >
              {expandedView ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
            </button>

            <button
              onClick={handleEndCall}
              className="p-2 text-neutral-400 hover:text-red-400 rounded-lg hover:bg-neutral-800 transition cursor-pointer"
              title="Leave Call"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {recordingNotice && (
          <div className="px-4 py-1.5 bg-emerald-950/80 border-b border-emerald-800/70 text-emerald-200 text-xs flex items-center justify-between gap-2">
            <span>{recordingNotice}</span>
            <button
              type="button"
              onClick={() => setRecordingNotice(null)}
              className="text-emerald-400 hover:text-white text-[11px] font-bold cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* CALL STATUS BANNER FOR CUSTOMER & SELLER */}
        {role === 'customer' ? (
          <div className={`px-4 py-2 border-b text-xs font-bold flex items-center justify-between transition-colors ${
            remotePeer && hasRemoteStream
              ? 'bg-emerald-950/80 text-emerald-300 border-emerald-800/80'
              : callStatus === 'declined' || callStatus === 'ended'
              ? 'bg-red-950/80 text-red-300 border-red-800/80'
              : 'bg-amber-950/80 text-amber-300 border-amber-800/80'
          }`}>
            <div className="flex items-center gap-2">
              <span className={`w-2 h-2 rounded-full ${
                remotePeer && hasRemoteStream ? 'bg-emerald-400' : callStatus === 'declined' ? 'bg-red-400' : 'bg-amber-400 animate-ping'
              }`} />
              <span>
                {remotePeer && hasRemoteStream
                  ? `Connected live with ${remoteName} (${rtcState}).`
                  : remotePeer
                  ? `${remoteName} joined the room — establishing video feed...`
                  : callStatus === 'declined'
                  ? (cameraNotice || 'Seller is currently occupied. You can leave a message in the call chat.')
                  : 'Ringing Seller Studio... Video call invitation sent to seller.'}
              </span>
            </div>
            <span className="text-[10px] font-mono opacity-80 uppercase tracking-widest">
              Status: {remotePeer ? 'live' : callStatus}
            </span>
          </div>
        ) : cameraNotice ? (
          <div className="px-4 py-2 border-b border-amber-800/70 bg-amber-950/70 text-amber-200 text-xs flex items-center justify-between gap-3">
            <span>{cameraNotice}</span>
            <button
              type="button"
              onClick={() => startLocalCamera()}
              className="px-2.5 py-1 bg-amber-500 hover:bg-amber-400 text-neutral-950 font-bold text-[11px] rounded-lg flex items-center gap-1 cursor-pointer shrink-0"
            >
              <RefreshCw className="w-3 h-3" />
              Retry Camera
            </button>
          </div>
        ) : null}

        {/* MAIN VIDEO STAGE & SIDEBAR */}
        <div className="flex-1 min-h-0 flex flex-col md:flex-row bg-neutral-950 overflow-hidden relative">

          {/* VIDEO STAGE */}
          <div className="flex-1 min-h-0 relative flex flex-col justify-between items-center bg-black overflow-hidden p-2 sm:p-4">

            {/* --- LAYOUT MODE 1: ZOOM 2-WAY GRID VIEW (EQUAL SPLIT) --- */}
            {viewLayout === 'grid' && (
              <div className="w-full h-full min-h-0 grid grid-cols-1 md:grid-cols-2 gap-3 relative rounded-xl overflow-hidden flex-1">

                {/* REMOTE PARTICIPANT TILE */}
                <div className="relative h-full min-h-[240px] bg-neutral-900 border border-neutral-800 rounded-2xl overflow-hidden flex flex-col justify-between group shadow-xl">
                  <div className="absolute top-3 left-3 z-20 flex items-center gap-2 px-3 py-1 bg-black/70 backdrop-blur-md rounded-xl text-xs font-bold text-white border border-white/10">
                    <div className={`w-2 h-2 rounded-full ${remotePeer ? 'bg-emerald-500 animate-pulse' : 'bg-amber-400'}`} />
                    <span>{remoteName}</span>
                    {remotePeer && !remotePeer.micActive && <MicOff className="w-3.5 h-3.5 text-red-400" />}
                  </div>

                  {product && (
                    <div className="absolute top-3 right-3 z-20 flex items-center gap-1 bg-black/70 backdrop-blur-md p-1 rounded-xl border border-white/10 text-[10px]">
                      <button
                        onClick={() => setRemoteViewMode('camera')}
                        className={`px-2 py-0.5 rounded-lg font-bold transition cursor-pointer ${
                          remoteViewMode === 'camera' ? 'bg-emerald-600 text-white' : 'text-neutral-400 hover:text-white'
                        }`}
                      >
                        Video
                      </button>
                      <button
                        onClick={() => setRemoteViewMode('product')}
                        className={`px-2 py-0.5 rounded-lg font-bold transition cursor-pointer ${
                          remoteViewMode === 'product' ? 'bg-amber-600 text-white' : 'text-neutral-400 hover:text-white'
                        }`}
                      >
                        Item
                      </button>
                    </div>
                  )}

                  <div className="w-full h-full min-h-[240px] relative bg-neutral-950 flex items-center justify-center overflow-hidden">
                    {/* Keep remote video rendered; if product view is selected, overlay product showcase without stopping media playback */}
                    {renderRemoteStageContent()}
                    {remoteViewMode === 'product' && product && (
                      <div className="absolute inset-0 z-10 w-full h-full flex items-center justify-center p-4 bg-neutral-900">
                        {product.images?.[0] && (
                          <img
                            src={resolveImageUrl(product.images[0], { kind: 'product', label: product.name, category: product.category })}
                            alt={product.name}
                            referrerPolicy="no-referrer"
                            onError={(e) => {
                              const fallback = getFallbackImage({ kind: 'product', label: product.name, category: product.category });
                              if (e.currentTarget.src !== fallback) e.currentTarget.src = fallback;
                            }}
                            className="max-h-full max-w-full object-contain drop-shadow-2xl rounded-xl"
                          />
                        )}
                        <div className="absolute bottom-3 left-3 right-3 bg-black/80 backdrop-blur-md p-2.5 rounded-xl border border-white/10 flex justify-between items-center">
                          <div>
                            <p className="text-xs font-bold text-white">{product.name}</p>
                            <p className="text-xs font-mono font-bold text-emerald-400">${product.price.toFixed(2)} USD</p>
                          </div>
                          {onAddToCart && (
                            <button
                              onClick={() => onAddToCart(product)}
                              className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs rounded-xl flex items-center gap-1 cursor-pointer"
                            >
                              <ShoppingBag className="w-3.5 h-3.5" />
                              Add
                            </button>
                          )}
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="absolute bottom-3 left-3 z-20 flex items-center gap-1.5 text-[10px] text-neutral-300 bg-black/70 backdrop-blur-md px-2.5 py-1 rounded-xl border border-white/5">
                    <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
                    <span>{remotePeer ? 'Encrypted WebRTC Live Stream' : 'Awaiting Peer Stream'}</span>
                  </div>
                </div>

                {/* LOCAL PARTICIPANT TILE (YOU) */}
                <div className="relative h-full min-h-[240px] bg-neutral-900 border border-neutral-800 rounded-2xl overflow-hidden flex items-center justify-center shadow-xl">
                  <div className="absolute top-3 left-3 z-20 flex items-center gap-2 px-3 py-1 bg-black/70 backdrop-blur-md rounded-xl text-xs font-bold text-white border border-white/10">
                    <span className="w-2 h-2 rounded-full bg-blue-500" />
                    <span>You ({currentUser?.name || (role === 'seller' ? 'Seller Host' : 'Customer')})</span>
                  </div>

                  {cameraMode === 'virtual' && (
                    <button
                      type="button"
                      onClick={() => startLocalCamera()}
                      className="absolute top-3 right-3 z-20 px-2.5 py-1 bg-amber-500/90 hover:bg-amber-400 text-neutral-950 rounded-xl text-[10px] font-bold flex items-center gap-1 cursor-pointer"
                      title="Retry physical webcam capture"
                    >
                      <RefreshCw className="w-3 h-3" />
                      <span>Use Real Cam</span>
                    </button>
                  )}

                  {cameraActive ? (
                    <video
                      ref={setLocalVideoRef}
                      autoPlay
                      playsInline
                      muted
                      className={`w-full h-full object-cover rounded-2xl ${
                        cameraMode === 'webcam' ? 'transform -scale-x-100' : ''
                      }`}
                    />
                  ) : (
                    <div className="text-center p-6 space-y-2">
                      <div className="w-16 h-16 rounded-full bg-neutral-800 flex items-center justify-center mx-auto text-neutral-500">
                        <VideoOff className="h-8 w-8" />
                      </div>
                      <p className="text-xs text-neutral-400 font-semibold">Your camera is turned off</p>
                    </div>
                  )}

                  <div className="absolute bottom-3 right-3 z-20 flex items-center gap-2">
                    <div className={`p-2 rounded-xl text-white text-xs ${micActive ? 'bg-emerald-600' : 'bg-red-600 shadow-lg'}`}>
                      {micActive ? <Mic className="h-4 w-4" /> : <MicOff className="h-4 w-4" />}
                    </div>
                  </div>
                </div>

              </div>
            )}

            {/* --- LAYOUT MODE 2: ACTIVE SPEAKER VIEW (FULL STAGE + PiP) --- */}
            {viewLayout === 'speaker' && (
              <div className="w-full h-full min-h-[260px] relative rounded-2xl overflow-hidden bg-neutral-950 flex-1 border border-neutral-800">
                {renderRemoteStageContent()}

                <div className="absolute top-4 left-4 z-20 flex items-center gap-2 px-3 py-1.5 bg-black/80 backdrop-blur-md rounded-xl text-xs font-bold text-white border border-white/10">
                  <span className={`w-2.5 h-2.5 rounded-full ${remotePeer ? 'bg-emerald-500 animate-pulse' : 'bg-amber-400'}`} />
                  <span>Speaker: {remoteName}</span>
                </div>

                {/* Floating PiP Local Video */}
                <div className="absolute bottom-4 right-4 z-20 w-44 sm:w-56 aspect-video bg-neutral-900 border-2 border-emerald-500/50 rounded-2xl overflow-hidden shadow-2xl group">
                  <div className="absolute top-1.5 left-2 z-10 text-[9px] font-bold text-white bg-black/60 px-1.5 py-0.5 rounded">
                    You
                  </div>
                  {cameraActive ? (
                    <video
                      ref={setLocalVideoRef}
                      autoPlay
                      playsInline
                      muted
                      className={`w-full h-full object-cover ${cameraMode === 'webcam' ? 'transform -scale-x-100' : ''}`}
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-neutral-500 text-xs font-bold">
                      Camera Off
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* --- LAYOUT MODE 3: PRODUCT SPOTLIGHT VIEW --- */}
            {viewLayout === 'product' && product && (
              <div className="w-full h-full min-h-[260px] flex flex-col md:flex-row gap-4 relative rounded-2xl overflow-hidden bg-neutral-900 p-4 border border-neutral-800 flex-1">
                <div className="flex-1 flex flex-col items-center justify-center relative bg-neutral-950 rounded-2xl p-4">
                  {product.images?.[0] && (
                    <img
                      src={resolveImageUrl(product.images[0], { kind: 'product', label: product.name, category: product.category })}
                      alt={product.name}
                      referrerPolicy="no-referrer"
                      onError={(e) => {
                        const fallback = getFallbackImage({ kind: 'product', label: product.name, category: product.category });
                        if (e.currentTarget.src !== fallback) e.currentTarget.src = fallback;
                      }}
                      className="max-h-72 object-contain drop-shadow-2xl rounded-xl"
                    />
                  )}
                  <div className="mt-3 text-center space-y-1">
                    <h3 className="text-base font-bold text-white">{product.name}</h3>
                    <p className="text-sm font-mono font-bold text-emerald-400">${product.price.toFixed(2)} USD</p>
                  </div>
                </div>

                <div className="w-full md:w-64 flex md:flex-col gap-3">
                  <div className="flex-1 relative aspect-video bg-neutral-950 rounded-2xl border border-neutral-800 overflow-hidden">
                    <div className="absolute top-1.5 left-2 z-20 text-[9px] font-bold text-white bg-black/60 px-1.5 py-0.5 rounded">
                      {remoteName}
                    </div>
                    {renderRemoteStageContent(true)}
                  </div>

                  <div className="flex-1 relative aspect-video bg-neutral-950 rounded-2xl border border-neutral-800 overflow-hidden">
                    <div className="absolute top-1.5 left-2 z-10 text-[9px] font-bold text-white bg-black/60 px-1.5 py-0.5 rounded">
                      You
                    </div>
                    {cameraActive ? (
                      <video
                        ref={setLocalVideoRef}
                        autoPlay
                        playsInline
                        muted
                        className={`w-full h-full object-cover ${cameraMode === 'webcam' ? 'transform -scale-x-100' : ''}`}
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-neutral-500 text-xs">Camera Off</div>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* IN-CALL CONTROL BAR & FLOATING REACTIONS */}
            <div className="mt-3 w-full max-w-2xl bg-neutral-900/95 border border-neutral-800 backdrop-blur-xl rounded-2xl p-2.5 flex items-center justify-between shadow-2xl shrink-0 gap-2">

              <div className="flex items-center gap-1.5">
                <button
                  onClick={toggleMic}
                  className={`p-3 rounded-xl transition flex items-center gap-1.5 cursor-pointer ${
                    micActive
                      ? 'bg-neutral-800 hover:bg-neutral-700 text-white'
                      : 'bg-red-600 text-white shadow-lg shadow-red-600/30'
                  }`}
                  title={micActive ? 'Mute Microphone' : 'Unmute Microphone'}
                >
                  {micActive ? <Mic className="h-5 w-5" /> : <MicOff className="h-5 w-5" />}
                </button>

                <button
                  onClick={toggleCamera}
                  className={`p-3 rounded-xl transition flex items-center gap-1.5 cursor-pointer ${
                    cameraActive
                      ? 'bg-neutral-800 hover:bg-neutral-700 text-white'
                      : 'bg-red-600 text-white shadow-lg shadow-red-600/30'
                  }`}
                  title={cameraActive ? 'Turn Off Camera' : 'Turn On Camera'}
                >
                  {cameraActive ? <Video className="h-5 w-5" /> : <VideoOff className="h-5 w-5" />}
                </button>

                <button
                  onClick={toggleRemoteAudio}
                  className={`p-3 rounded-xl transition flex items-center gap-1.5 cursor-pointer ${
                    !remoteMuted
                      ? 'bg-neutral-800 hover:bg-neutral-700 text-white'
                      : 'bg-amber-600 text-white shadow-lg shadow-amber-600/30'
                  }`}
                  title={remoteMuted ? 'Unmute Remote Speaker' : 'Mute Remote Speaker'}
                >
                  {remoteMuted ? <VolumeX className="h-5 w-5" /> : <Volume2 className="h-5 w-5" />}
                </button>

                <button
                  onClick={toggleScreenShare}
                  className={`p-3 rounded-xl transition hidden sm:flex items-center gap-1.5 cursor-pointer ${
                    screenSharing
                      ? 'bg-blue-600 text-white shadow-lg shadow-blue-600/30'
                      : 'bg-neutral-800 hover:bg-neutral-700 text-white'
                  }`}
                  title={screenSharing ? 'Stop Screen Share' : 'Share Screen'}
                >
                  <Monitor className="h-5 w-5" />
                </button>
              </div>

              {/* IN-CALL EMOJI REACTIONS */}
              <div className="hidden sm:flex items-center gap-1 bg-neutral-950 p-1 rounded-xl border border-neutral-800">
                {['👏', '👍', '❤️', '🔥', '💡'].map((emoji) => (
                  <button
                    key={emoji}
                    onClick={() => triggerReaction(emoji)}
                    className="px-2 py-1 hover:bg-neutral-800 rounded-lg text-base transition cursor-pointer active:scale-125"
                    title={`Send ${emoji} reaction`}
                  >
                    {emoji}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-1.5">
                {/* Temporary Recording Controls */}
                {!isRecording && (
                  <select
                    value={retentionHours}
                    onChange={(e) => setRetentionHours(Number(e.target.value))}
                    disabled={isSavingRecording}
                    title="Temporary storage retention duration"
                    className="hidden md:block px-2 py-2.5 rounded-xl bg-neutral-800 border border-neutral-700 text-neutral-200 text-[11px] font-bold cursor-pointer focus:outline-hidden"
                  >
                    <option value={1}>Save 1h</option>
                    <option value={6}>Save 6h</option>
                    <option value={24}>Save 24h</option>
                    <option value={72}>Save 72h</option>
                  </select>
                )}

                <button
                  type="button"
                  onClick={isRecording ? () => void stopCallRecording() : () => void startCallRecording()}
                  disabled={isSavingRecording || callStatus === 'declined' || callStatus === 'ended'}
                  className={`p-3 rounded-xl transition flex items-center gap-1.5 cursor-pointer font-bold text-xs disabled:opacity-50 ${
                    isRecording
                      ? 'bg-red-600 hover:bg-red-500 text-white shadow-lg shadow-red-600/30 animate-pulse'
                      : 'bg-neutral-800 hover:bg-neutral-700 text-white'
                  }`}
                  title={isRecording ? 'Stop & Save Temporary Recording' : 'Start Recording Call'}
                >
                  {isSavingRecording ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span className="hidden lg:inline">Saving...</span>
                    </>
                  ) : isRecording ? (
                    <>
                      <Square className="h-4 w-4 fill-current" />
                      <span className="hidden sm:inline">Stop ({formatTime(recordingDurationSec)})</span>
                    </>
                  ) : (
                    <>
                      <Circle className="h-4 w-4 text-red-500 fill-red-500" />
                      <span className="hidden lg:inline">Record</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    const next = !showRecordingsSidebar;
                    setShowRecordingsSidebar(next);
                    if (next) {
                      setShowChatSidebar(false);
                      setShowProductSidebar(false);
                    }
                  }}
                  className={`p-3 rounded-xl transition relative flex items-center gap-1.5 cursor-pointer ${
                    showRecordingsSidebar
                      ? 'bg-emerald-600 text-white'
                      : 'bg-neutral-800 hover:bg-neutral-700 text-white'
                  }`}
                  title="Saved Recordings & Email Sharing"
                >
                  <Mail className="h-5 w-5" />
                  {savedRecordings.length > 0 && (
                    <span className="absolute -top-1 -right-1 w-4 h-4 bg-emerald-500 text-white text-[9px] font-bold rounded-full flex items-center justify-center">
                      {savedRecordings.length}
                    </span>
                  )}
                </button>

                <button
                  onClick={() => {
                    const next = !showChatSidebar;
                    setShowChatSidebar(next);
                    if (next) setShowRecordingsSidebar(false);
                  }}
                  className={`p-3 rounded-xl transition relative flex items-center gap-1.5 cursor-pointer ${
                    showChatSidebar
                      ? 'bg-emerald-600 text-white'
                      : 'bg-neutral-800 hover:bg-neutral-700 text-white'
                  }`}
                  title="Toggle Live Chat"
                >
                  <MessageSquare className="h-5 w-5" />
                  {messages.length > 0 && (
                    <span className="absolute -top-1 -right-1 w-4 h-4 bg-red-500 text-white text-[9px] font-bold rounded-full flex items-center justify-center">
                      {messages.length}
                    </span>
                  )}
                </button>

                {product && (
                  <button
                    onClick={() => {
                      const next = !showProductSidebar;
                      setShowProductSidebar(next);
                      if (next) setShowRecordingsSidebar(false);
                    }}
                    className={`p-3 rounded-xl transition flex items-center gap-1.5 cursor-pointer ${
                      showProductSidebar
                        ? 'bg-amber-600 text-white'
                        : 'bg-neutral-800 hover:bg-neutral-700 text-white'
                    }`}
                    title="Toggle Product Card"
                  >
                    <ShoppingBag className="h-5 w-5" />
                  </button>
                )}

                <button
                  onClick={handleEndCall}
                  className="p-3 bg-red-600 hover:bg-red-500 text-white font-bold rounded-xl shadow-lg shadow-red-600/40 transition cursor-pointer flex items-center gap-1.5"
                  title="End Video Call"
                >
                  <PhoneOff className="h-5 w-5" />
                  <span className="text-xs font-bold hidden md:inline">End Call</span>
                </button>
              </div>

            </div>

          </div>

          {/* SIDEBAR: TEMPORARY CALL RECORDINGS & EMAIL SHARING */}
          {showRecordingsSidebar && (
            <div className="w-full md:w-96 bg-neutral-900 border-l border-neutral-800 flex flex-col shrink-0 h-full overflow-hidden">
              <div className="p-3 border-b border-neutral-800 flex items-center justify-between">
                <h4 className="text-xs font-bold text-neutral-200 flex items-center gap-1.5">
                  <Film className="h-4 w-4 text-emerald-400" />
                  Temporary Call Recordings ({savedRecordings.length})
                </h4>
                <button
                  type="button"
                  onClick={() => setShowRecordingsSidebar(false)}
                  className="text-neutral-500 hover:text-white text-xs cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="flex-1 p-3 overflow-y-auto space-y-3">
                <CallRecordingsPanel
                  recordings={savedRecordings}
                  actorId={getParticipantId()}
                  defaultRole={role}
                  defaultEmail={currentUser?.email || ''}
                  dark={true}
                  onRecordingUpdated={(updated) => {
                    setSavedRecordings((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
                  }}
                  onRecordingDeleted={(deletedId) => {
                    setSavedRecordings((prev) => prev.filter((r) => r.id !== deletedId));
                  }}
                />
              </div>
            </div>
          )}

          {/* SIDEBAR: PRODUCT DETAILS & PURCHASING CARD */}
          {showProductSidebar && product && (
            <div className="w-full md:w-80 bg-neutral-900 border-l border-neutral-800 p-4 flex flex-col justify-between shrink-0 overflow-y-auto">
              <div className="space-y-4">
                <div className="flex items-center justify-between pb-3 border-b border-neutral-800">
                  <h4 className="text-xs font-bold text-neutral-300 uppercase tracking-wider flex items-center gap-1.5">
                    <ShoppingBag className="h-4 w-4 text-amber-500" />
                    Live Featured Product
                  </h4>
                  <button
                    onClick={() => setShowProductSidebar(false)}
                    className="text-neutral-500 hover:text-white text-xs cursor-pointer"
                  >
                    Hide
                  </button>
                </div>

                <div className="space-y-3">
                  {product.images?.[0] && (
                    <div className="aspect-square rounded-xl overflow-hidden bg-neutral-950 border border-neutral-800 relative">
                      <img
                        src={resolveImageUrl(product.images[0], { kind: 'product', label: product.name, category: product.category })}
                        alt={product.name}
                        referrerPolicy="no-referrer"
                        onError={(e) => {
                          const fallback = getFallbackImage({ kind: 'product', label: product.name, category: product.category });
                          if (e.currentTarget.src !== fallback) e.currentTarget.src = fallback;
                        }}
                        className="w-full h-full object-cover"
                      />
                      <div className="absolute top-2 right-2 px-2 py-1 bg-black/70 backdrop-blur-md text-[10px] text-emerald-400 font-bold rounded-md">
                        In Stock ({product.stock})
                      </div>
                    </div>
                  )}

                  <div>
                    <h3 className="text-sm font-bold text-white leading-tight">{product.name}</h3>
                    <p className="text-xs text-neutral-400 line-clamp-2 mt-1">{product.description}</p>
                  </div>

                  <div className="flex items-baseline gap-2">
                    <span className="text-xl font-extrabold text-white font-mono">
                      ${(product.price * (1 - (product.discount || 0) / 100)).toFixed(2)}
                    </span>
                    {product.discount > 0 && (
                      <span className="text-xs text-neutral-500 line-through font-mono">
                        ${product.price.toFixed(2)}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <div className="pt-4 space-y-2 border-t border-neutral-800 mt-4">
                {onAddToCart && (
                  <button
                    onClick={() => onAddToCart(product)}
                    className="w-full py-2.5 px-4 bg-amber-600 hover:bg-amber-500 text-white font-bold text-xs rounded-xl flex items-center justify-center gap-2 cursor-pointer shadow-lg shadow-amber-600/20 transition"
                  >
                    <ShoppingBag className="h-4 w-4" />
                    Add To Cart (${(product.price * (1 - (product.discount || 0) / 100)).toFixed(2)})
                  </button>
                )}

                <p className="text-[10px] text-center text-neutral-500 flex items-center justify-center gap-1">
                  <CheckCircle2 className="h-3 w-3 text-emerald-400" />
                  Ask seller questions live before purchasing
                </p>
              </div>
            </div>
          )}

          {/* SIDEBAR: IN-CALL LIVE CHAT */}
          {showChatSidebar && (
            <div className="w-full md:w-80 bg-neutral-900 border-l border-neutral-800 flex flex-col justify-between shrink-0 h-full">

              <div className="p-3 border-b border-neutral-800 flex items-center justify-between">
                <h4 className="text-xs font-bold text-neutral-200 flex items-center gap-1.5">
                  <MessageSquare className="h-4 w-4 text-emerald-400" />
                  Live Call Messaging
                </h4>
                <button
                  onClick={() => setShowChatSidebar(false)}
                  className="text-neutral-500 hover:text-white text-xs cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="flex-1 p-3 overflow-y-auto space-y-3">
                {messages.length === 0 ? (
                  <div className="text-center py-8 text-xs text-neutral-500">
                    No messages yet. Say hello to start chatting!
                  </div>
                ) : (
                  messages.map((m) => (
                    <div
                      key={m.id}
                      className={`flex flex-col ${
                        m.role === role ? 'items-end' : 'items-start'
                      }`}
                    >
                      <div className="flex items-center gap-1 text-[10px] text-neutral-500 mb-0.5">
                        <span className="font-semibold text-neutral-300">{m.senderName}</span>
                        <span>• {m.time}</span>
                      </div>
                      <div
                        className={`max-w-[85%] p-2.5 rounded-2xl text-xs leading-relaxed ${
                          m.role === role
                            ? 'bg-emerald-600 text-white rounded-br-none'
                            : 'bg-neutral-800 text-neutral-200 border border-neutral-700 rounded-bl-none'
                        }`}
                      >
                        {m.text}
                      </div>
                    </div>
                  ))
                )}
              </div>

              <form onSubmit={handleSendMessage} className="p-3 border-t border-neutral-800 flex items-center gap-2">
                <input
                  type="text"
                  value={inputMessage}
                  onChange={(e) => setInputMessage(e.target.value)}
                  placeholder={`Message ${role === 'seller' ? 'customer' : 'seller'}...`}
                  className="flex-1 px-3 py-2 bg-neutral-950 border border-neutral-800 rounded-xl text-xs text-white placeholder-neutral-500 focus:outline-hidden focus:border-emerald-500"
                />
                <button
                  type="submit"
                  className="p-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl cursor-pointer transition"
                >
                  <Send className="h-4 w-4" />
                </button>
              </form>

            </div>
          )}

        </div>

      </div>
    </div>
  );
};
