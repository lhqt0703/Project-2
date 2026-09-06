## 7. Các Bài Học & Kinh Nghiệm Đã Rút Ra (Lessons Learned & Anti-patterns)
Dưới đây là các lưu ý quan trọng rút ra từ thực tế phát triển để tránh lặp lại lỗi cũ trong các phiên làm việc tiếp theo:

- **Đồng bộ dữ liệu Vote Realtime (`wolfVotes`, `dayVotes`, `trialVotes`)**:
  - Dữ liệu vote realtime từ Server phát về qua socket được `useGameSocketSync` ghi trực tiếp lên `room` (ví dụ `room.wolfVotes`, `room.wolfVotes2`).
  - Khi đọc dữ liệu vote trong các hook vai trò (`useWolfRole`, `useDayVoteRole`) và UI (`PlayerPositions`), BẮT BUỘC sử dụng fallback song song: `(room.wolfVotes || room.daNghichState?.wolfVotes)`. Tránh chỉ đọc ở `daNghichState` làm trôi vote.

- **Bảo toàn dữ liệu Vote khi người chơi Disconnect (Mất kết nối)**:
  - Trong handler `disconnect` trên backend, TUYỆT ĐỐI KHÔNG reset phiếu hoặc xóa chốt phiếu của người chơi (`room.dayVotes[id] = null`, `room.dayLocked[id] = false`, `room.trialVotes[id] = null`). Phiếu đã chốt của người chơi phải được giữ nguyên.

- **Tính toán tổng số Cử tọa / Voter (`y` trong badge `x/y`)**:
  - Tổng số phiếu cần tính (`y`) dựa trên TỔNG SỐ NGƯỜI CHƠI CÒN SỐNG.
  - KHÔNG được dùng `isPlayerConnected` để lọc bớt người chơi rớt mạng ra khỏi `getActiveDayVoters`. Người chơi mất kết nối tạm thời vẫn là người chơi còn sống trong ván đấu.

- **Đồng bộ kiểu dữ liệu TypeScript (`RoomLike`)**:
  - Khi bổ sung thuộc tính mới vào `room` (như `wolfVotes`, `wolfVotes2`, `wildWolfConvert...`), bắt buộc phải khai báo bổ sung vào `interface RoomLike` trong [PlayerPositions.tsx](file:///b:/Project-2/frontend/src/components/PlayerPositions.tsx) và [useWolfRole.tsx](file:///b:/Project-2/frontend/src/pages/gameRoles/useWolfRole.tsx) để tránh lỗi TypeScript lặp lại.

- **Kỹ thuật Animation Gradient Chuyển Màu Mượt (Glassmorphic / Badges)**:
  - Để chuyển gradient màu mượt (như Đỏ tied <-> Xanh winner trên vote badge), hãy dùng 2 layer gradient tuyệt đối lồng nhau và transition thuộc tính `opacity: 0 -> 1` cùng `box-shadow` thay vì đổi trực tiếp `background`.

- **Tối ưu tốc độ chuyển trang phòng chờ (Zero-Latency Navigation & Prefetching)**:
  - Các component phòng chờ chính ([RoomRouter.tsx](file:///b:/Project-2/frontend/src/pages/RoomRouter.tsx), [Room.tsx](file:///b:/Project-2/frontend/src/pages/Room.tsx), [CoTyPhuRoom.tsx](file:///b:/Project-2/frontend/src/pages/CoTyPhuRoom.tsx)) BẮT BUỘC phải **import trực tiếp (Eager Import)**, TUYỆT ĐỐI KHÔNG dùng `React.lazy()` bọc quanh `Room`.
  - Việc `lazy()` component phòng chờ sẽ kích hoạt `Suspense` và buộc Vite dev server tải/biên dịch on-the-fly hàng chục module & asset glob, gây trễ 1-2s và nháy màn hình "Đang tải thông tin phòng...".
  - **Chiến lược ưu tiên:** Import trực tiếp phòng chờ để giảm thời gian chờ khi bấm tạo phòng. Tận dụng thời gian chờ trong phòng để **Prefetch ngầm** đúng chế độ game qua dynamic `import()` trong `useEffect` dựa theo `room.gameMode` (ví dụ: `da_nghich` -> `import("./GameDaNghich")`).
  - Eager import chuyển chi phí tải code sang lúc khởi động ứng dụng, không bảo đảm "0ms" hoàn toàn. Các route nội bộ ít dùng (như `DevSpawn`) nên lazy hoàn toàn để giảm module graph ban đầu.

- **Kiến trúc App Shell ngoài React chống màn hình "chết" khi Safari reload (Zero-JS Loading Shell & Progressive Hydration)**:
  - **Bối cảnh & Vấn đề**: Trình duyệt di động (đặc biệt Safari trên iOS) thường xuyên giải phóng bộ nhớ (tab eviction) khi người dùng chuyển app hoặc tắt màn hình tạm thời. Khi quay lại, tab bị cold reload. Nếu chờ React parse JS + tải bundle + load asset maps khổng lồ, người dùng sẽ thấy màn hình trống/tối 1–3s gây tưởng lầm game bị treo.
  - **Anti-patterns cần tránh**:
    - TUYỆT ĐỐI KHÔNG dùng modal/popup "Đang kết nối lại..." nổi che màn hình (gây nhấp nháy, che mất thao tác và ức chế trải nghiệm).
    - KHÔNG bắt người dùng phải tải xong toàn bộ hàng trăm asset hình ảnh, thẻ bài, âm thanh phụ trước khi hiện giao diện.
  - **App Shell tĩnh ngoài React (`index.html`)**:
    - Dựng khung sườn tĩnh (`#app-loading-shell`) trực tiếp trong HTML thuần bên ngoài `#root`, hiển thị nền đen và ảnh tối giản `board.svg`.
    - Dùng `<link rel="preload">` cho `board.svg` và tải font `Lexend` bất đồng bộ không chặn render (`media="print"` onload `this.media='all'`). Shell này xuất hiện tức thì 0ms trước khi React hay Socket.IO được nạp.
  - **Điều kiện kích hoạt theo Session (`sessionStorage`)**:
    - Loading shell **chỉ được kích hoạt khi reload/khôi phục lại đúng phòng đang chơi**, KHÔNG hiện khi người dùng truy cập trang chủ (`/`), `/lobby` hay lần đầu mở link phòng mới.
    - Cơ chế: Inline script trong `<head>` của `index.html` so khớp `roomId` trên URL query với `werewolfActiveRoomId` trong `sessionStorage`. Chỉ khi khớp (`path === "/room" || path === "/game"`) mới gắn class `app-use-loading-shell`. Khi người chơi điều hướng về trang ngoài phòng, key này tự động bị xóa.
  - **Cơ chế Tín hiệu sẵn sàng (`AppReadySignal`) & Cross-Fade**:
    - Shell mặc định `display: none`. Khi có class `app-use-loading-shell`, shell mới hiển thị (`display: grid`), còn `#root` có `opacity: 0`.
    - Component `<AppReadySignal />` điều phối thời điểm tắt shell qua 2 frame `requestAnimationFrame` để gắn class `app-is-ready` lên `<html>`. CSS thực hiện cross-fade 420ms (shell fade-out ẩn đi, giao diện React fade-in hiện lên).
    - Phân tầng điều kiện sẵn sàng:
      - Các route thông thường (`/`, `/lobby`, `/roleselect`): Tự động phát tín hiệu ngay sau khi React mount.
      - Route `/room`: Chờ có dữ liệu `room` hợp lệ từ socket mới mount `<AppReadySignal rememberCurrentRoom />`.
      - Route `/game`: Bọc `<Suspense>` quanh các component chế độ game lazy; chỉ khi có dữ liệu phòng VÀ chunk chế độ game tương ứng (`GameDaNghich`, `GameCoTyPhu`,...) tải xong và render thì `<AppReadySignal rememberCurrentRoom />` mới mount.
  - **Quy tắc Tải dần (Progressive Loading - UI trước, Assets sau)**:
    - Thứ tự ưu tiên hiển thị: Nền + Header + Khung bàn chơi & Vị trí người chơi hiện trước.
    - Avatar, ảnh vai trò, âm thanh, sticker, hiệu ứng animation phụ: Tuyệt đối KHÔNG được giữ chân shell. Chúng được tải ngầm song song, ảnh nào tải xong hiện ảnh đó (dùng nền mờ/placeholder nếu chưa tải kịp).
  - **Cơ chế thoát kẹt an toàn (Escape Hatches / Fallback Timeout)**:
    - Nếu phòng tải quá lâu (>10s) hoặc có lỗi: Component `<RoomLoadStatus>` tự kích hoạt `<AppReadySignal />` để hạ shell, hiển thị thông báo lỗi kèm nút "Tải lại" và "Về sảnh".
    - Nếu React crash hoặc mất mạng hoàn toàn trước khi JS chạy: Inline script trong `index.html` có timeout 15s tự động gắn class `app-bootstrap-failed` để hiện màn hình cứu trợ `#app-bootstrap-error`.
