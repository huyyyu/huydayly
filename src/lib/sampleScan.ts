/**
 * Generates a realistic low-quality scanned Physics exam page (with scan border,
 * header/footer clutter, diagonal watermark, formulas, oscillation graph, and RLC circuit)
 * as a File object so users can test the full Gemini digitization pipeline immediately.
 */
export async function createSamplePhysicsScanFile(): Promise<File> {
  const width = 1240;
  const height = 1754;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Không thể tạo ảnh mẫu trên trình duyệt.');
  }

  // Aged slightly yellowish/grayish scanned paper background
  ctx.fillStyle = '#EAE7DF';
  ctx.fillRect(0, 0, width, height);

  // Dark photocopy scan edges (artifacts to be removed by AI)
  const leftGrad = ctx.createLinearGradient(0, 0, 58, 0);
  leftGrad.addColorStop(0, '#1A1A1A');
  leftGrad.addColorStop(0.6, '#4B4B4B');
  leftGrad.addColorStop(1, 'rgba(234,231,223,0)');
  ctx.fillStyle = leftGrad;
  ctx.fillRect(0, 0, 58, height);

  ctx.fillStyle = '#262626';
  ctx.fillRect(0, 0, width, 24);
  ctx.fillRect(0, height - 28, width, 28);

  // Subtle speckles / photocopy noise
  ctx.fillStyle = 'rgba(40,40,40,0.16)';
  for (let i = 0; i < 650; i++) {
    const nx = (Math.sin(i * 12.9898) * 43758.5453) % 1;
    const ny = (Math.sin(i * 78.233) * 43758.5453) % 1;
    const x = Math.abs(nx) * width;
    const y = Math.abs(ny) * height;
    ctx.fillRect(x, y, 2, 2);
  }

  // Slight tilt to simulate crooked flatbed scan
  ctx.save();
  ctx.translate(width / 2, height / 2);
  ctx.rotate(-0.008);
  ctx.translate(-width / 2, -height / 2);

  // Header noise (AI must strip)
  ctx.fillStyle = '#4A4A4A';
  ctx.font = 'italic 22px "Times New Roman", serif';
  ctx.fillText('Tai lieu on thi THPT Quoc Gia — Website: tailieuvatly-demo.vn', 95, 86);
  ctx.strokeStyle = '#666666';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(95, 98);
  ctx.lineTo(1145, 98);
  ctx.stroke();

  // Diagonal Watermark (AI must strip)
  ctx.save();
  ctx.translate(width / 2, height / 2);
  ctx.rotate(-Math.PI / 5);
  ctx.fillStyle = 'rgba(130, 130, 130, 0.24)';
  ctx.font = 'bold 84px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('TAILIEUVATLY.VN - BAN QUYEN', 0, 0);
  ctx.restore();

  // Main Physics content
  ctx.fillStyle = '#181818';
  ctx.textAlign = 'center';
  ctx.font = 'bold 34px "Times New Roman", serif';
  ctx.fillText('CHUYÊN ĐỀ: DAO ĐỘNG CƠ & DÒNG ĐIỆN XOAY CHIỀU', width / 2, 165);

  ctx.textAlign = 'left';
  ctx.font = 'bold 28px "Times New Roman", serif';
  ctx.fillText('Câu 1:', 95, 240);
  ctx.font = '27px "Times New Roman", serif';
  ctx.fillText('Một chất điểm dao động điều hòa trên trục Ox có đồ thị li độ x theo thời gian t', 195, 240);
  ctx.fillText('như hình vẽ bên dưới. Lấy π² = 10. Phương trình dao động của chất điểm là:', 95, 282);

  // Draw Oscillation Graph (x vs t)
  const gx = 210;
  const gy = 485;
  ctx.strokeStyle = '#1F1F1F';
  ctx.lineWidth = 2.5;
  // Ox vertical axis
  ctx.beginPath();
  ctx.moveTo(gx, gy + 135);
  ctx.lineTo(gx, gy - 145);
  ctx.stroke();
  // Arrow x
  ctx.beginPath();
  ctx.moveTo(gx - 7, gy - 130);
  ctx.lineTo(gx, gy - 148);
  ctx.lineTo(gx + 7, gy - 130);
  ctx.stroke();
  // Ot horizontal axis
  ctx.beginPath();
  ctx.moveTo(gx - 25, gy);
  ctx.lineTo(gx + 640, gy);
  ctx.stroke();
  // Arrow t
  ctx.beginPath();
  ctx.moveTo(gx + 625, gy - 7);
  ctx.lineTo(gx + 644, gy);
  ctx.lineTo(gx + 625, gy + 7);
  ctx.stroke();

  // Labels on axes
  ctx.font = 'italic 25px "Times New Roman", serif';
  ctx.fillText('x (cm)', gx + 14, gy - 132);
  ctx.fillText('t (s)', gx + 615, gy + 34);
  ctx.font = '24px "Times New Roman", serif';
  ctx.fillText('O', gx - 28, gy + 26);
  ctx.fillText('4', gx - 28, gy - 92);
  ctx.fillText('-4', gx - 38, gy + 106);

  // Dashed guide lines
  ctx.save();
  ctx.setLineDash([7, 7]);
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(gx, gy - 100);
  ctx.lineTo(gx + 540, gy - 100);
  ctx.moveTo(gx, gy + 100);
  ctx.lineTo(gx + 540, gy + 100);
  ctx.moveTo(gx + 180, gy);
  ctx.lineTo(gx + 180, gy + 100);
  ctx.moveTo(gx + 360, gy);
  ctx.lineTo(gx + 360, gy - 100);
  ctx.stroke();
  ctx.restore();

  ctx.fillText('0,5', gx + 165, gy - 12);
  ctx.fillText('1,0', gx + 345, gy + 30);

  // Cosine curve x = 4 cos(2πt)
  ctx.strokeStyle = '#1E3A8A';
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  for (let px = 0; px <= 540; px += 2) {
    const tNorm = px / 360; // T = 1.0s => 360px
    const y = gy - 100 * Math.cos(2 * Math.PI * tNorm);
    if (px === 0) ctx.moveTo(gx + px, y);
    else ctx.lineTo(gx + px, y);
  }
  ctx.stroke();

  // Options for Question 1
  ctx.fillStyle = '#181818';
  ctx.font = '26px "Times New Roman", serif';
  ctx.fillText('A. x = 4cos(2πt) (cm).', 115, 675);
  ctx.fillText('B. x = 4cos(2πt + π/2) (cm).', 620, 675);
  ctx.fillText('C. x = 4cos(πt - π/2) (cm).', 115, 725);
  ctx.fillText('D. x = 4cos(πt) (cm).', 620, 725);

  // Question 2 with RLC circuit
  ctx.font = 'bold 28px "Times New Roman", serif';
  ctx.fillText('Câu 2:', 95, 820);
  ctx.font = '27px "Times New Roman", serif';
  ctx.fillText('Cho đoạn mạch điện xoay chiều AB gồm điện trở thuần R = 100 Ω, cuộn cảm', 195, 820);
  ctx.fillText('thuần có độ tự cảm L = 1/π (H) và tụ điện có điện dung C = 10⁻⁴/(2π) (F) mắc nối', 95, 862);
  ctx.fillText('tiếp như hình vẽ. Đặt vào hai đầu A, B điện áp u = 200√2 cos(100πt) (V).', 95, 904);
  ctx.fillText('Tổng trở Z của đoạn mạch AB và cường độ dòng điện hiệu dụng I lần lượt là:', 95, 946);

  // Draw RLC series circuit diagram
  const cy = 1075;
  ctx.strokeStyle = '#181818';
  ctx.lineWidth = 2.6;

  // Point A
  ctx.beginPath();
  ctx.arc(170, cy, 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.font = 'bold 25px "Times New Roman", serif';
  ctx.fillText('A', 155, cy - 18);

  // Wire A -> R
  ctx.beginPath();
  ctx.moveTo(175, cy);
  ctx.lineTo(270, cy);
  ctx.stroke();

  // Resistor R
  ctx.strokeRect(270, cy - 22, 130, 44);
  ctx.font = 'italic 26px "Times New Roman", serif';
  ctx.fillText('R', 325, cy - 34);

  // Wire R -> L
  ctx.beginPath();
  ctx.moveTo(400, cy);
  ctx.lineTo(495, cy);
  ctx.stroke();

  // Inductor L (4 loops)
  ctx.beginPath();
  for (let i = 0; i < 4; i++) {
    ctx.arc(515 + i * 36, cy, 18, Math.PI, 0, false);
  }
  ctx.stroke();
  ctx.fillText('L', 562, cy - 34);

  // Wire L -> C
  ctx.beginPath();
  ctx.moveTo(641, cy);
  ctx.lineTo(765, cy);
  ctx.stroke();

  // Capacitor C
  ctx.beginPath();
  ctx.moveTo(765, cy - 36);
  ctx.lineTo(765, cy + 36);
  ctx.moveTo(787, cy - 36);
  ctx.lineTo(787, cy + 36);
  ctx.stroke();
  ctx.fillText('C', 766, cy - 48);

  // Wire C -> B
  ctx.beginPath();
  ctx.moveTo(787, cy);
  ctx.lineTo(940, cy);
  ctx.stroke();

  // Point B
  ctx.beginPath();
  ctx.arc(945, cy, 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.font = 'bold 25px "Times New Roman", serif';
  ctx.fillText('B', 938, cy - 18);

  // Options for Question 2
  ctx.font = '26px "Times New Roman", serif';
  ctx.fillText('A. Z = 100√2 Ω; I = √2 A.', 115, 1185);
  ctx.fillText('B. Z = 200 Ω; I = 1 A.', 620, 1185);
  ctx.fillText('C. Z = 100 Ω; I = 2 A.', 115, 1235);
  ctx.fillText('D. Z = 100√2 Ω; I = 2 A.', 620, 1235);

  // Question 3 (Force vector on inclined plane)
  ctx.font = 'bold 28px "Times New Roman", serif';
  ctx.fillText('Câu 3:', 95, 1345);
  ctx.font = '27px "Times New Roman", serif';
  ctx.fillText('Một vật có khối lượng m = 2 kg trượt không ma sát từ đỉnh mặt phẳng nghiêng góc', 195, 1345);
  ctx.fillText('α = 30° so với phương ngang. Lấy g = 10 m/s². Gia tốc của vật và độ lớn phản lực', 95, 1387);
  ctx.fillText('vuông góc N của mặt phẳng nghiêng tác dụng lên vật có giá trị là:', 95, 1429);

  ctx.font = '26px "Times New Roman", serif';
  ctx.fillText('A. a = 5 m/s²; N = 10√3 N.', 115, 1495);
  ctx.fillText('B. a = 5√3 m/s²; N = 10 N.', 620, 1495);
  ctx.fillText('C. a = 10 m/s²; N = 20 N.', 115, 1545);
  ctx.fillText('D. a = 5 m/s²; N = 20 N.', 620, 1545);

  // Footer noise (AI must strip)
  ctx.strokeStyle = '#666666';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(95, 1650);
  ctx.lineTo(1145, 1650);
  ctx.stroke();
  ctx.fillStyle = '#4A4A4A';
  ctx.font = '22px "Times New Roman", serif';
  ctx.fillText('Trang 14 / 48 — Lưu hành nội bộ — Hotline: 0900.xxx.xxx', 95, 1688);

  ctx.restore();

  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob((b) => resolve(b), 'image/jpeg', 0.88)
  );
  canvas.width = 0;
  canvas.height = 0;

  if (!blob) {
    throw new Error('Không thể xuất ảnh mẫu.');
  }

  return new File([blob], 'de_vat_ly_scan_mau.jpg', { type: 'image/jpeg' });
}
