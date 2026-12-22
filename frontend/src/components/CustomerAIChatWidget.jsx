import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bot, Send, X, RotateCcw, Sparkles, Headset } from 'lucide-react';
import { createTourSlug } from '../utils/slugify';

const GATEWAY_URL = (
  import.meta.env.VITE_BACKEND_URL ||
  import.meta.env.VITE_API_BASE_URL ||
  (typeof window !== 'undefined' && window.location.hostname !== 'localhost' && window.location.hostname !== '127.0.0.1'
    ? 'https://travel-management-system-new.onrender.com'
    : 'http://localhost:5000')
).replace(/\/+$/, '');

const API_BASE_URL = `${GATEWAY_URL}/api/chat`;

const CustomerAIChatWidget = () => {
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState(() => {
    const saved = sessionStorage.getItem('travel_ai_chat_messages');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          // Lọc bỏ tin nhắn cũ có nhắc tới CSDL hoặc welcome-msg
          return parsed.filter(m => m.id !== 'welcome-msg' && !m.text?.includes('Cơ sở dữ liệu'));
        }
      } catch (e) {}
    }
    return [];
  });

  const [inputQuestion, setInputQuestion] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const messagesEndRef = useRef(null);
  const inputRef = useRef(null);
  const chatWindowRef = useRef(null);
  const navigate = useNavigate();

  // Tự động thu nhỏ cửa sổ chat khi click ra ngoài
  useEffect(() => {
    if (!isOpen) return;
    const handleClickOutside = (event) => {
      if (chatWindowRef.current && !chatWindowRef.current.contains(event.target)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isOpen]);

  // Lưu lịch sử chat tạm vào sessionStorage
  useEffect(() => {
    if (messages.length > 0) {
      sessionStorage.setItem('travel_ai_chat_messages', JSON.stringify(messages));
    } else {
      sessionStorage.removeItem('travel_ai_chat_messages');
    }
    scrollToBottom();
  }, [messages, isTyping]);

  // Xóa sạch lịch sử chat & đóng khung chat ngay khi người dùng đăng xuất
  useEffect(() => {
    const resetChatOnLogout = () => {
      sessionStorage.removeItem('travel_ai_chat_messages');
      sessionStorage.removeItem('pending_custom_tour_draft');
      setMessages([]);
      setInputQuestion('');
      setIsTyping(false);
      setIsOpen(false);
    };
    const handleStorageChange = (e) => {
      if (e.key === 'token' && !e.newValue) {
        resetChatOnLogout();
      }
    };
    window.addEventListener('travelvn:logout', resetChatOnLogout);
    window.addEventListener('storage', handleStorageChange);
    return () => {
      window.removeEventListener('travelvn:logout', resetChatOnLogout);
      window.removeEventListener('storage', handleStorageChange);
    };
  }, []);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  const handleOpen = () => {
    setIsOpen(true);
    setTimeout(() => {
      inputRef.current?.focus();
    }, 150);
  };

  const handleClose = () => {
    setIsOpen(false);
  };

  useEffect(() => {
    if (isOpen && !isTyping) {
      const timer = setTimeout(() => {
        inputRef.current?.focus();
      }, 50);
      return () => clearTimeout(timer);
    }
  }, [isOpen, isTyping]);

  const handleReset = () => {
    setMessages([]);
    sessionStorage.removeItem('travel_ai_chat_messages');
  };

  const handleHandoffToStaff = () => {
    setIsOpen(false);
    window.dispatchEvent(new CustomEvent('open-staff-chat'));
  };

  const handleSendMessage = async (textToSend) => {
    const q = (textToSend || inputQuestion).trim();
    if (!q || isTyping) return;

    if (q === 'Liên hệ nhân viên' || q === 'Tư vấn trực tiếp') {
      handleHandoffToStaff();
      return;
    }

    const userMsg = {
      id: 'user-' + Date.now(),
      sender: 'user',
      text: q,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    };

    const historySnapshot = messages.filter(m => !m.excludeFromHistory).slice(-8);
    const latestCustomTourDraft = [...messages].reverse().find(m => m.customTourDraft?.draft)?.customTourDraft?.draft || null;
    setMessages(prev => [...prev, userMsg]);
    setInputQuestion('');
    setIsTyping(true);

    const aiMsgId = 'ai-' + (Date.now() + 1);
    let aiMsgCreated = false;
    let streamedText = '';
    let doneReceived = false;

    const upsertAiMessage = (text, extra = {}) => {
      if (!aiMsgCreated) {
        aiMsgCreated = true;
        setMessages(prev => [
          ...prev,
          {
            id: aiMsgId,
            sender: 'ai',
            text,
            suggestions: [],
            handoffSuggested: false,
            timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
            ...extra
          }
        ]);
      } else {
        setMessages(prev =>
          prev.map(m => (m.id === aiMsgId ? { ...m, text, ...extra } : m))
        );
      }
    };

    try {
      const token = localStorage.getItem('token');
      const headers = { 'Content-Type': 'application/json' };
      if (token) headers.Authorization = `Bearer ${token}`;

      try {
        const response = await fetch(`${API_BASE_URL}/ai/stream`, {
          method: 'POST',
          headers,
          body: JSON.stringify({
            question: q,
            conversationHistory: historySnapshot,
            currentCustomTourDraft: latestCustomTourDraft
          })
        });

        if (response.status === 403) {
          const secErr = new Error('SECURITY_BLOCKED_403');
          secErr.isSecurityBlocked = true;
          throw secErr;
        }
        if (!response.ok || !response.body) {
          const errBody = await response.json().catch(() => ({}));
          throw new Error(errBody.message || 'Không thể kết nối máy chủ AI');
        }

        const reader = response.body.getReader();
        const decoder = new TextDecoder('utf-8');
        let buffer = '';

        const processSseFrame = (frame) => {
          const lines = frame.split('\n');
          let eventType = 'message';
          let dataStr = '';
          for (const line of lines) {
            if (line.startsWith('event:')) eventType = line.slice(6).trim();
            else if (line.startsWith('data:')) dataStr += line.slice(5).trim();
          }
          if (!dataStr) return;
          let payload;
          try {
            payload = JSON.parse(dataStr);
          } catch {
            return;
          }

          if (eventType === 'delta' && payload.text) {
            streamedText += payload.text;
            setIsTyping(false);
            upsertAiMessage(streamedText);
          } else if (eventType === 'done') {
            doneReceived = true;
            const isGuardrail = payload.mode === 'guardrail';
            if (isGuardrail) {
              setMessages(prev => prev.map(m => (m.id === userMsg.id ? { ...m, excludeFromHistory: true } : m)));
            }
            upsertAiMessage(payload.reply || streamedText, {
              suggestions: payload.suggestions || [],
              handoffSuggested: Boolean(payload.handoffSuggested),
              customTourDraft: payload.customTourDraft || null,
              excludeFromHistory: isGuardrail
            });
          } else if (eventType === 'error') {
            throw new Error(payload.message || 'Lỗi luồng AI');
          }
        };

        while (true) {
          const { done, value } = await reader.read();
          if (value) {
            buffer += decoder.decode(value, { stream: !done }).replace(/\r\n/g, '\n');
          }

          const frames = buffer.split('\n\n');
          buffer = frames.pop() || '';
          for (const frame of frames) {
            processSseFrame(frame);
          }

          if (done) {
            if (buffer.trim()) {
              processSseFrame(buffer.trim());
              buffer = '';
            }
            break;
          }
        }
      } catch (streamErr) {
        if (streamErr.isSecurityBlocked) {
          throw streamErr;
        }
        if (doneReceived || (aiMsgCreated && streamedText.trim().length > 0)) {
          console.warn('Stream AI kết thúc sớm sau khi đã nhận nội dung, giữ nguyên câu trả lời hiện tại:', streamErr.message);
          return;
        }
        console.warn('Lỗi stream AI, đang thử lại với endpoint dự phòng /ai/ask:', streamErr.message);
        const fallbackRes = await fetch(`${API_BASE_URL}/ai/ask`, {
          method: 'POST',
          headers,
          body: JSON.stringify({
            question: q,
            conversationHistory: historySnapshot,
            currentCustomTourDraft: latestCustomTourDraft
          })
        });
        if (fallbackRes.status === 403) {
          const secErr = new Error('SECURITY_BLOCKED_403');
          secErr.isSecurityBlocked = true;
          throw secErr;
        }
        const fallbackData = await fallbackRes.json();
        const replyText = fallbackData?.data?.reply || fallbackData?.data?.answer;
        if (fallbackData?.success && replyText) {
          const isGuardrail = fallbackData?.data?.mode === 'guardrail';
          if (isGuardrail) {
            setMessages(prev => prev.map(m => (m.id === userMsg.id ? { ...m, excludeFromHistory: true } : m)));
          }
          setIsTyping(false);
          upsertAiMessage(replyText, {
            suggestions: fallbackData.data.suggestions || [],
            handoffSuggested: Boolean(fallbackData.data.handoffSuggested),
            customTourDraft: fallbackData.data.customTourDraft || null,
            excludeFromHistory: isGuardrail
          });
          return;
        }
        throw streamErr;
      }

      if (!aiMsgCreated) {
        upsertAiMessage('Xin lỗi, hiện chưa có phản hồi từ AI. Quý khách vui lòng thử lại hoặc liên hệ nhân viên hỗ trợ.', {
          handoffSuggested: true,
          suggestions: ['Liên hệ nhân viên']
        });
      }
    } catch (error) {
      console.error('Lỗi hỏi AI:', error);
      // Loại tin nhắn lỗi/bị chặn khỏi history để các câu hỏi sau không bị WAF chặn theo
      setMessages(prev => prev.map(m => (m.id === userMsg.id ? { ...m, excludeFromHistory: true } : m)));
      if (error.isSecurityBlocked) {
        upsertAiMessage(
          'Xin lỗi, yêu cầu của Quý khách chứa ký tự hoặc nội dung không hợp lệ về mặt bảo mật nên hệ thống từ chối xử lý.\n\nQuý khách vui lòng đặt câu hỏi bình thường về tour du lịch hoặc dịch vụ của TravelVN nhé!',
          {
            handoffSuggested: false,
            suggestions: ['Tour Đà Lạt', 'Chính sách hủy tour', 'Xem tour nổi bật'],
            excludeFromHistory: true
          }
        );
      } else {
        upsertAiMessage(
          error.message && error.message.includes('quá nhanh')
            ? error.message
            : 'Dạ xin lỗi Quý khách, kết nối tới trợ lý AI đang bận. Quý khách vui lòng thử lại hoặc bấm **Liên hệ nhân viên** bên dưới để được tư vấn viên hỗ trợ trực tiếp nhé!',
          {
            handoffSuggested: true,
            suggestions: ['Liên hệ nhân viên', 'Tour Đà Lạt', 'Chính sách hủy tour'],
            excludeFromHistory: true
          }
        );
      }
    } finally {
      setIsTyping(false);
    }
  };

  // Hàm render Markdown đơn giản (in đậm, link, bullet point, tiêu đề)
  const renderFormattedText = (content) => {
    if (!content) return null;

    const cleanedContent = String(content)
      .replace(/\$\\?(?:rightarrow|to)\$/gi, '→')
      .replace(/\\(?:rightarrow|to)\b/gi, '→')
      .replace(/\$\\?(?:approx)\$/gi, '≈');

    const lines = cleanedContent.split('\n');

    return (
      <div style={{ lineHeight: '1.6', fontSize: '13.5px' }}>
        {lines.map((line, idx) => {
          const trimmedLine = line.trim();
          // Tiêu đề ###
          if (trimmedLine.startsWith('### ')) {
            return (
              <h4 key={idx} style={{ margin: '10px 0 4px', fontSize: '14px', color: '#0f172a', fontWeight: '800' }}>
                {renderInlineMarkdown(trimmedLine.replace(/^###\s+/, ''))}
              </h4>
            );
          }
          // Dòng đánh số 1. 2. 3.
          const numMatch = trimmedLine.match(/^(\d+)\.\s+(.*)$/);
          if (numMatch) {
            return (
              <div
                key={idx}
                style={{
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: '8px',
                  marginTop: idx === 0 ? '2px' : '10px',
                  marginBottom: '4px',
                  paddingTop: idx === 0 ? 0 : '8px',
                  borderTop: idx === 0 ? 'none' : '1px dashed #e2e8f0'
                }}
              >
                <span
                  style={{
                    minWidth: '20px',
                    height: '20px',
                    borderRadius: '6px',
                    background: '#e0f2fe',
                    color: '#0369a1',
                    fontSize: '11.5px',
                    fontWeight: '800',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    marginTop: '1px',
                    flexShrink: 0
                  }}
                >
                  {numMatch[1]}
                </span>
                <div style={{ flex: 1, fontWeight: '700', color: '#0f172a', lineHeight: '1.45' }}>
                  {renderInlineMarkdown(numMatch[2])}
                </div>
              </div>
            );
          }
          // Dòng gạch đầu dòng •, -, hoặc *
          if (/^[•*-]\s+/.test(trimmedLine)) {
            return (
              <div key={idx} style={{ display: 'flex', alignItems: 'flex-start', gap: '7px', margin: '3px 0', paddingLeft: '6px', color: '#334155' }}>
                <span style={{ color: '#0ea5e9', fontWeight: '800', lineHeight: '1.5' }}>•</span>
                <span style={{ flex: 1, lineHeight: '1.55' }}>{renderInlineMarkdown(trimmedLine.replace(/^[•*-]\s+/, ''))}</span>
              </div>
            );
          }
          // Dòng rỗng
          if (!line.trim()) {
            return <div key={idx} style={{ height: '6px' }} />;
          }

          return (
            <p key={idx} style={{ margin: '3px 0' }}>
              {renderInlineMarkdown(line)}
            </p>
          );
        })}
      </div>
    );
  };

  // Render in đậm **text**, link [text](url), code `text`
  const renderInlineMarkdown = (text) => {
    // Tách link dạng [Text](/url)
    const linkRegex = /\[([^\]]+)\]\(([^)]+)\)/g;
    const parts = [];
    let lastIdx = 0;
    let match;

    while ((match = linkRegex.exec(text)) !== null) {
      if (match.index > lastIdx) {
        parts.push({ type: 'text', content: text.substring(lastIdx, match.index) });
      }
      parts.push({ type: 'link', label: match[1], url: match[2] });
      lastIdx = match.index + match[0].length;
    }
    if (lastIdx < text.length) {
      parts.push({ type: 'text', content: text.substring(lastIdx) });
    }

    return parts.map((part, i) => {
      if (part.type === 'link') {
        return (
          <span
            key={i}
            onClick={() => {
              if (part.url.startsWith('/')) {
                let targetUrl = part.url;
                const matchTour = targetUrl.match(/^\/tour\/(\d+)$/);
                if (matchTour && part.label) {
                  targetUrl = `/tour/${createTourSlug({ tour_id: matchTour[1], tour_name: part.label })}`;
                }
                navigate(targetUrl);
              } else {
                window.open(part.url, '_blank');
              }
            }}
            style={{
              color: '#0369a1',
              fontWeight: '700',
              textDecoration: 'none',
              borderBottom: '1px solid #bae6fd',
              cursor: 'pointer',
              display: 'inline'
            }}
            title="Bấm để xem chi tiết"
          >
            {renderBoldAndCode(part.label)} ↗
          </span>
        );
      }
      return <span key={i}>{renderBoldAndCode(part.content)}</span>;
    });
  };

  const renderBoldAndCode = (str) => {
    // Render in đậm **bold**, in nghiêng *italic*, và code `text`
    const boldParts = str.split(/(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`)/g);
    return boldParts.map((b, j) => {
      if (b.startsWith('**') && b.endsWith('**')) {
        return <strong key={j} style={{ color: '#0f172a', fontWeight: '700' }}>{b.slice(2, -2)}</strong>;
      }
      if (b.startsWith('*') && b.endsWith('*') && b.length > 2) {
        return <em key={j} style={{ color: '#334155', fontStyle: 'italic' }}>{b.slice(1, -1)}</em>;
      }
      if (b.startsWith('`') && b.endsWith('`')) {
        return (
          <code key={j} style={{ background: '#f1f5f9', padding: '1px 5px', borderRadius: '4px', color: '#0369a1', fontFamily: 'monospace', fontSize: '12px' }}>
            {b.slice(1, -1)}
          </code>
        );
      }
      return b.replace(/\*\*/g, '');
    });
  };

  return (
    <>
      {/* 1. NÚT ROBOT CHAT AI NỔI - ĐẶT NGAY PHÍA TRÊN NÚT MESSAGE */}
      {!isOpen && (
        <div className="floating-ai-widget" style={{ position: 'fixed', bottom: '104px', right: '28px', zIndex: 99998 }}>
          <button
            onClick={handleOpen}
            style={{
              width: '64px',
              height: '64px',
              borderRadius: '50%',
              background: 'linear-gradient(135deg, #168BEB 0%, #102A43 100%)',
              border: 'none',
              color: '#ffffff',
              boxShadow: '0 8px 24px rgba(22, 139, 235, 0.4), 0 0 0 3px rgba(255, 255, 255, 0.35)',
              cursor: 'pointer',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              transition: 'all 0.3s cubic-bezier(0.175, 0.885, 0.32, 1.275)',
              position: 'relative'
            }}
            onMouseEnter={e => {
              e.currentTarget.style.transform = 'scale(1.08) translateY(-2px)';
              e.currentTarget.style.boxShadow = '0 12px 30px rgba(139, 92, 246, 0.6), 0 0 0 4px rgba(255, 255, 255, 0.4)';
            }}
            onMouseLeave={e => {
              e.currentTarget.style.transform = 'scale(1) translateY(0)';
              e.currentTarget.style.boxShadow = '0 8px 24px rgba(139, 92, 246, 0.45), 0 0 0 3px rgba(255, 255, 255, 0.3)';
            }}
            title="Trợ lý du lịch AI"
          >
            <Bot size={30} style={{ animation: 'bounce 2s infinite' }} />
            <span style={{
              fontSize: '10px',
              fontWeight: '900',
              letterSpacing: '0.5px',
              marginTop: '1px',
              textTransform: 'uppercase'
            }}>
              AI BOT
            </span>

            {/* Sparkle badge */}
            <span style={{
              position: 'absolute',
              top: '-3px',
              right: '-3px',
              background: '#fbbf24',
              color: '#78350f',
              fontSize: '10px',
              fontWeight: '900',
              padding: '2px 5px',
              borderRadius: '10px',
              boxShadow: '0 2px 6px rgba(0,0,0,0.15)',
              border: '1.5px solid #fff'
            }}>
              AI
            </span>
          </button>
        </div>
      )}

      {/* 2. CỬA SỔ CHAT ROBOT AI */}
      {isOpen && (
        <div
          ref={chatWindowRef}
          style={{
          position: 'fixed',
          bottom: '24px',
          right: '24px',
          width: '410px',
          maxWidth: 'calc(100vw - 32px)',
          height: '620px',
          maxHeight: 'calc(100vh - 48px)',
          backgroundColor: '#ffffff',
          borderRadius: '24px',
          boxShadow: '0 20px 50px rgba(15, 23, 42, 0.25), 0 0 0 1px rgba(99, 102, 241, 0.15)',
          zIndex: 100000,
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
          animation: 'chatSlideIn 0.25s ease-out'
        }}>
          {/* HEADER */}
          <div style={{
            background: 'linear-gradient(135deg, #102A43 0%, #168BEB 100%)',
            color: '#ffffff',
            padding: '16px 20px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            boxShadow: '0 4px 12px rgba(16, 42, 67, 0.18)'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
              <div style={{
                width: '42px',
                height: '42px',
                borderRadius: '14px',
                background: 'rgba(255, 255, 255, 0.2)',
                backdropFilter: 'blur(8px)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: '22px',
                border: '1px solid rgba(255, 255, 255, 0.3)'
              }}>
                🤖
              </div>
              <div>
                <h3 style={{ margin: 0, fontSize: '16.5px', fontWeight: '800', letterSpacing: '-0.2px', color: '#ffffff' }}>
                  Trợ lý du lịch AI
                </h3>
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <button
                onClick={handleHandoffToStaff}
                title="Chuyển sang nhân viên hỗ trợ trực tiếp"
                style={{
                  background: '#FF9852',
                  border: 'none',
                  color: '#ffffff',
                  height: '32px',
                  padding: '0 10px',
                  borderRadius: '10px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '5px',
                  fontSize: '12px',
                  fontWeight: '700',
                  cursor: 'pointer',
                  transition: 'opacity 0.2s'
                }}
                onMouseEnter={e => e.currentTarget.style.opacity = '0.9'}
                onMouseLeave={e => e.currentTarget.style.opacity = '1'}
              >
                <Headset size={14} />
                <span>Nhân viên</span>
              </button>
              <button
                onClick={handleReset}
                title="Làm mới cuộc trò chuyện"
                style={{
                  background: 'rgba(255, 255, 255, 0.15)',
                  border: 'none',
                  color: '#ffffff',
                  width: '32px',
                  height: '32px',
                  borderRadius: '10px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                  transition: 'background 0.2s'
                }}
                onMouseEnter={e => e.currentTarget.style.background = 'rgba(255,255,255,0.3)'}
                onMouseLeave={e => e.currentTarget.style.background = 'rgba(255,255,255,0.15)'}
              >
                <RotateCcw size={16} />
              </button>
              <button
                onClick={handleClose}
                title="Đóng cửa sổ"
                style={{
                  background: 'rgba(255, 255, 255, 0.15)',
                  border: 'none',
                  color: '#ffffff',
                  width: '32px',
                  height: '32px',
                  borderRadius: '10px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                  transition: 'background 0.2s'
                }}
                onMouseEnter={e => e.currentTarget.style.background = 'rgba(255,255,255,0.3)'}
                onMouseLeave={e => e.currentTarget.style.background = 'rgba(255,255,255,0.15)'}
              >
                <X size={18} />
              </button>
            </div>
          </div>

          {/* VÙNG DANH SÁCH TIN NHẮN */}
          <div style={{
            flex: 1,
            overflowY: 'auto',
            padding: '16px',
            backgroundColor: '#f8fafc',
            display: 'flex',
            flexDirection: 'column',
            gap: '14px'
          }}>
            {messages.length === 0 && (
              <div style={{
                margin: 'auto 0',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                textAlign: 'center',
                padding: '24px 16px'
              }}>
                <div style={{
                  width: '56px',
                  height: '56px',
                  borderRadius: '50%',
                  background: 'linear-gradient(135deg, #6366f1 0%, #ec4899 100%)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: '28px',
                  boxShadow: '0 8px 20px rgba(99, 102, 241, 0.25)',
                  marginBottom: '12px'
                }}>
                  🤖
                </div>
                <h4 style={{ margin: '0 0 6px 0', fontSize: '16px', fontWeight: '800', color: '#1e293b' }}>
                  Trợ lý du lịch AI
                </h4>
                <p style={{ margin: '0 0 20px 0', fontSize: '13px', color: '#64748b', maxWidth: '300px', lineHeight: '1.5' }}>
                  Xin chào! Em có thể giúp Quý khách tìm kiếm tour, lịch trình, giá vé hoặc chính sách đặt tour.
                </p>

                <div style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  gap: '8px',
                  justifyContent: 'center',
                  maxWidth: '340px'
                }}>
                  {[
                    'Tour Phú Quốc giá bao nhiêu?',
                    'Có những tour Đà Lạt nào?',
                    'Lịch khởi hành tour sắp tới',
                    'Chính sách hủy và đổi lịch tour',
                    'Chính sách giá vé trẻ em'
                  ].map((sug, idx) => (
                    <button
                      key={idx}
                      onClick={() => handleSendMessage(sug)}
                      style={{
                        background: '#ffffff',
                        border: '1px solid #e2e8f0',
                        borderRadius: '16px',
                        padding: '6px 12px',
                        fontSize: '12px',
                        color: '#334155',
                        fontWeight: '600',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '5px',
                        boxShadow: '0 1px 3px rgba(0,0,0,0.04)',
                        transition: 'all 0.18s ease'
                      }}
                      onMouseEnter={e => {
                        e.currentTarget.style.borderColor = '#6366f1';
                        e.currentTarget.style.color = '#4f46e5';
                        e.currentTarget.style.background = '#eef2ff';
                        e.currentTarget.style.transform = 'translateY(-1px)';
                      }}
                      onMouseLeave={e => {
                        e.currentTarget.style.borderColor = '#e2e8f0';
                        e.currentTarget.style.color = '#334155';
                        e.currentTarget.style.background = '#ffffff';
                        e.currentTarget.style.transform = 'translateY(0)';
                      }}
                    >
                      <Sparkles size={12} color="#6366f1" />
                      <span>{sug}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {(() => {
              const latestDraftMsgId = [...messages].reverse().find(item => item.customTourDraft?.draft)?.id;
              return messages.map((m) => {
                const isAi = m.sender === 'ai';
                const isLatestDraft = m.id === latestDraftMsgId;
              return (
                <div
                  key={m.id}
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: isAi ? 'flex-start' : 'flex-end',
                    maxWidth: '100%'
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'flex-start', gap: '8px', maxWidth: '88%' }}>
                    {isAi && (
                      <div style={{
                        width: '30px',
                        height: '30px',
                        borderRadius: '50%',
                        background: 'linear-gradient(135deg, #6366f1 0%, #ec4899 100%)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontSize: '15px',
                        flexShrink: 0,
                        color: '#fff',
                        boxShadow: '0 2px 6px rgba(99, 102, 241, 0.3)'
                      }}>
                        🤖
                      </div>
                    )}
                    <div style={{
                      backgroundColor: isAi ? '#ffffff' : '#4f46e5',
                      color: isAi ? '#1e293b' : '#ffffff',
                      padding: '12px 16px',
                      borderRadius: isAi ? '4px 18px 18px 18px' : '18px 18px 4px 18px',
                      boxShadow: isAi ? '0 3px 12px rgba(0,0,0,0.05), 0 0 0 1px #e2e8f0' : '0 4px 14px rgba(79, 70, 229, 0.35)',
                      wordBreak: 'break-word'
                    }}>
                      {isAi ? renderFormattedText(m.text) : <span style={{ fontSize: '13.5px', lineHeight: '1.5' }}>{m.text}</span>}
                      
                      <div style={{
                        fontSize: '10.5px',
                        marginTop: '6px',
                        textAlign: 'right',
                        opacity: 0.65,
                        color: isAi ? '#64748b' : '#c7d2fe'
                      }}>
                        {m.timestamp}
                      </div>
                    </div>
                  </div>

                  {/* THẺ TÓM TẮT & NÚT MỞ FORM THIẾT KẾ TOUR ĐÃ ĐIỀN SẴN */}
                  {isAi && m.customTourDraft?.draft && (
                    <div style={{
                      marginTop: '8px',
                      marginLeft: '38px',
                      maxWidth: '88%',
                      background: 'linear-gradient(135deg, #eff6ff 0%, #f5f3ff 100%)',
                      border: '1px solid #c7d2fe',
                      borderRadius: '12px',
                      padding: '10px 12px',
                      fontSize: '12px',
                      color: '#1e293b',
                      boxShadow: '0 2px 8px rgba(79, 70, 229, 0.08)'
                    }}>
                      <div style={{ fontWeight: '700', color: m.customTourDraft.missingFields?.length > 0 ? '#b45309' : '#4338ca', marginBottom: '4px', display: 'flex', alignItems: 'center', gap: '5px' }}>
                        <Sparkles size={13} />
                        <span>
                          {m.customTourDraft.missingFields?.length > 0
                            ? 'Đang thu thập thông tin Thiết kế Tour'
                            : 'Bản nháp Thiết kế Tour đã sẵn sàng'}
                        </span>
                      </div>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', color: '#334155', marginBottom: '6px' }}>
                        {m.customTourDraft.draft.destination && <span>📍 {m.customTourDraft.draft.destination}</span>}
                        {m.customTourDraft.draft.pickup_location && <span>• 🚐 Đón tại {m.customTourDraft.draft.pickup_location}</span>}
                        {m.customTourDraft.draft.duration_days && (
                          <span>
                            • ⏱️{' '}
                            {m.customTourDraft.draft.duration_days > 1
                              ? `${m.customTourDraft.draft.duration_days}N${m.customTourDraft.draft.duration_days - 1}Đ`
                              : '1 ngày'}
                          </span>
                        )}
                        {m.customTourDraft.draft.departure_date && (
                          <span>
                            • 📅{' '}
                            {/^\d{4}-\d{2}-\d{2}$/.test(m.customTourDraft.draft.departure_date)
                              ? m.customTourDraft.draft.departure_date.split('-').reverse().join('/')
                              : m.customTourDraft.draft.departure_date}
                          </span>
                        )}
                        {m.customTourDraft.draft.participants && (
                          <span>
                            • 👥 {m.customTourDraft.draft.participants.adults || 1} người lớn
                            {m.customTourDraft.draft.participants.children > 0 && `, ${m.customTourDraft.draft.participants.children} trẻ em`}
                            {m.customTourDraft.draft.participants.toddlers > 0 && `, ${m.customTourDraft.draft.participants.toddlers} trẻ nhỏ`}
                            {m.customTourDraft.draft.participants.infants > 0 && `, ${m.customTourDraft.draft.participants.infants} em bé`}
                          </span>
                        )}
                        {m.customTourDraft.draft.budget_estimate && (
                          <span>• 💰 {Number(m.customTourDraft.draft.budget_estimate).toLocaleString('vi-VN')}đ/khách</span>
                        )}
                        {m.customTourDraft.draft.hotelCategory === 'luxury' && <span>• 🏨 KS 4 sao</span>}
                        {m.customTourDraft.draft.hotelCategory === 'standard' && <span>• 🏨 KS tiêu chuẩn</span>}
                        {m.customTourDraft.draft.transportCategory === 'limousine' && <span>• 🚘 Xe Limousine</span>}
                        {m.customTourDraft.draft.transportCategory === 'standard' && <span>• 🚐 Xe tiêu chuẩn</span>}
                        {m.customTourDraft.draft.guideMode === 'company' && <span>• 🧑‍✈️ Có HDV riêng</span>}
                        {m.customTourDraft.draft.guideMode === 'self' && <span>• 🧭 Tự túc hướng dẫn viên</span>}
                      </div>
                      {m.customTourDraft.missingFields?.length > 0 ? (
                        <div style={{ color: '#b45309', fontSize: '11.5px', background: '#fffbeb', border: '1px solid #fde68a', borderRadius: '8px', padding: '7px 9px', lineHeight: '1.45' }}>
                          💬 Vui lòng nhắn bổ sung trong chat để AI điền đầy đủ: <strong>{m.customTourDraft.missingFields.join(', ')}</strong>
                        </div>
                      ) : isLatestDraft ? (
                        <button
                          type="button"
                          onClick={() => {
                            try {
                              sessionStorage.setItem('pending_custom_tour_draft', JSON.stringify(m.customTourDraft.draft));
                            } catch (e) {}
                            setIsOpen(false);
                            navigate('/build-tour', { state: { aiDraft: m.customTourDraft.draft, draftAppliedAt: Date.now() } });
                          }}
                          style={{
                            width: '100%',
                            padding: '8px 12px',
                            background: 'linear-gradient(135deg, #4f46e5 0%, #2563eb 100%)',
                            color: '#ffffff',
                            border: 'none',
                            borderRadius: '8px',
                            fontSize: '12.5px',
                            fontWeight: '700',
                            cursor: 'pointer',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            gap: '6px'
                          }}
                        >
                          <Sparkles size={13} />
                          <span>Mở form Thiết kế Tour đã điền sẵn</span>
                        </button>
                      ) : (
                        <div style={{ fontSize: '11px', color: '#64748b', fontStyle: 'italic' }}>
                          ✓ Đã cập nhật ở bản nháp mới nhất bên dưới
                        </div>
                      )}
                    </div>
                  )}

                  {/* CÁC GỢI Ý CÂU HỎI (SUGGESTIONS CHIPS) NẾU LÀ TIN AI */}
                  {isAi && m.suggestions && m.suggestions.length > 0 && (
                    <div style={{
                      display: 'flex',
                      flexWrap: 'wrap',
                      gap: '6px',
                      marginTop: '8px',
                      marginLeft: '38px',
                      maxWidth: '90%'
                    }}>
                      {m.suggestions.map((sug, sIdx) => (
                        <button
                          key={sIdx}
                          onClick={() => handleSendMessage(sug)}
                          style={{
                            background: '#ffffff',
                            border: '1px solid #cbd5e1',
                            borderRadius: '16px',
                            padding: '5px 12px',
                            fontSize: '12px',
                            color: '#334155',
                            fontWeight: '600',
                            cursor: 'pointer',
                            display: 'flex',
                            alignItems: 'center',
                            gap: '4px',
                            boxShadow: '0 1px 3px rgba(0,0,0,0.04)',
                            transition: 'all 0.18s ease'
                          }}
                          onMouseEnter={e => {
                            e.currentTarget.style.borderColor = '#6366f1';
                            e.currentTarget.style.color = '#4f46e5';
                            e.currentTarget.style.background = '#eef2ff';
                            e.currentTarget.style.transform = 'translateY(-1px)';
                          }}
                          onMouseLeave={e => {
                            e.currentTarget.style.borderColor = '#cbd5e1';
                            e.currentTarget.style.color = '#334155';
                            e.currentTarget.style.background = '#ffffff';
                            e.currentTarget.style.transform = 'translateY(0)';
                          }}
                        >
                          <Sparkles size={11} color="#6366f1" />
                          <span>{sug}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              );
              });
            })()}

            {/* TYPING INDICATOR */}
            {isTyping && (
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <div style={{
                  width: '30px',
                  height: '30px',
                  borderRadius: '50%',
                  background: 'linear-gradient(135deg, #6366f1 0%, #ec4899 100%)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: '15px',
                  color: '#fff'
                }}>
                  🤖
                </div>
                <div style={{
                  background: '#ffffff',
                  border: '1px solid #e2e8f0',
                  borderRadius: '4px 18px 18px 18px',
                  padding: '10px 16px',
                  boxShadow: '0 2px 8px rgba(0,0,0,0.04)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px'
                }}>
                  <div style={{ width: '7px', height: '7px', borderRadius: '50%', backgroundColor: '#6366f1', animation: 'bounce 1s infinite 0.1s' }}></div>
                  <div style={{ width: '7px', height: '7px', borderRadius: '50%', backgroundColor: '#8b5cf6', animation: 'bounce 1s infinite 0.25s' }}></div>
                  <div style={{ width: '7px', height: '7px', borderRadius: '50%', backgroundColor: '#ec4899', animation: 'bounce 1s infinite 0.4s' }}></div>
                  <span style={{ fontSize: '11.5px', color: '#64748b', marginLeft: '4px' }}>AI đang suy nghĩ...</span>
                </div>
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>

          {/* KHUNG SOẠN TIN NHẮN */}
          <div style={{
            padding: '12px 16px',
            backgroundColor: '#ffffff',
            borderTop: '1px solid #f1f5f9'
          }}>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleSendMessage();
              }}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                background: '#f8fafc',
                borderRadius: '16px',
                padding: '4px 6px 4px 14px',
                border: '1.5px solid #e2e8f0',
                transition: 'border 0.2s'
              }}
            >
              <input
                ref={inputRef}
                type="text"
                value={inputQuestion}
                onChange={e => setInputQuestion(e.target.value)}
                placeholder="Hỏi về tour du lịch, giá vé, lịch trình, chính sách..."
                style={{
                  flex: 1,
                  border: 'none',
                  outline: 'none',
                  backgroundColor: 'transparent',
                  fontSize: '13.5px',
                  color: '#1e293b'
                }}
              />
              <button
                type="submit"
                disabled={!inputQuestion.trim() || isTyping}
                style={{
                  width: '38px',
                  height: '38px',
                  borderRadius: '12px',
                  background: inputQuestion.trim() && !isTyping ? 'linear-gradient(135deg, #168BEB 0%, #102A43 100%)' : '#e2e8f0',
                  color: '#ffffff',
                  border: 'none',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: inputQuestion.trim() && !isTyping ? 'pointer' : 'default',
                  transition: 'all 0.2s',
                  boxShadow: inputQuestion.trim() && !isTyping ? '0 3px 8px rgba(79, 70, 229, 0.35)' : 'none'
                }}
              >
                <Send size={16} />
              </button>
            </form>
          </div>
        </div>
      )}
    </>
  );
};

export default CustomerAIChatWidget;
