/**
 * Xóa dữ liệu chat tạm trong sessionStorage và thông báo cho các widget chat reset state khi đăng xuất.
 */
export const clearChatSessionOnLogout = () => {
    try {
        sessionStorage.removeItem('travel_ai_chat_messages');
        sessionStorage.removeItem('pending_custom_tour_draft');
    } catch (e) {}
    if (typeof window !== 'undefined') {
        window.dispatchEvent(new Event('travelvn:logout'));
    }
};
