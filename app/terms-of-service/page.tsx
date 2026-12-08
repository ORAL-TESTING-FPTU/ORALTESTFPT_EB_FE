import type { Metadata } from "next";
import LegalDocument from "../../components/LegalDocument";

export const metadata: Metadata = {
  title: "Điều khoản dịch vụ | OralBank",
  description: "Điều kiện sử dụng OralBank, hệ thống quản lý bài kiểm tra và kho câu hỏi.",
};

export default function TermsOfServicePage() {
  return <LegalDocument
    kind="terms"
    eyebrow="Sử dụng có trách nhiệm"
    title="Điều khoản dịch vụ"
    summary="Các điều khoản cơ bản áp dụng khi bạn truy cập và sử dụng OralBank cho hoạt động quản lý học liệu và bài kiểm tra."
    updatedAt="08/12/2026"
    sections={[
      { title: "Chấp nhận điều khoản", paragraphs: ["Khi đăng nhập hoặc sử dụng OralBank, bạn đồng ý tuân thủ các điều khoản này cùng quy định sử dụng hệ thống của đơn vị bạn. Nếu không đồng ý, vui lòng ngừng sử dụng và liên hệ quản trị viên."] },
      { title: "Tài khoản và quyền truy cập", paragraphs: ["Tài khoản được cấp hoặc quản lý bởi quản trị viên đơn vị. Một số phương thức đăng nhập chỉ chấp nhận email thuộc miền được cấu hình và tài khoản đã được cấp quyền. Vai trò trong hệ thống quyết định những chức năng bạn có thể sử dụng.", "Bạn chịu trách nhiệm giữ an toàn thông tin đăng nhập, không chia sẻ phiên truy cập và thông báo sớm cho quản trị viên nếu phát hiện truy cập bất thường."] },
      { title: "Sử dụng phù hợp", paragraphs: ["Bạn chỉ được sử dụng OralBank cho mục đích học tập, giảng dạy và quản trị được đơn vị cho phép. Bạn đồng ý không:"], bullets: ["Truy cập, sửa, xóa hoặc tiết lộ dữ liệu vượt quá quyền được cấp.", "Can thiệp vào hoạt động, bảo mật hoặc tính sẵn sàng của hệ thống.", "Đưa lên nội dung mà bạn không có quyền sử dụng hoặc nội dung vi phạm quy định của đơn vị.", "Dùng hệ thống để giả mạo người khác hoặc thực hiện hành vi trái pháp luật."] },
      { title: "Nội dung do người dùng quản lý", paragraphs: ["Người dùng có quyền phù hợp chịu trách nhiệm về tính chính xác, quyền sử dụng và cách phân loại nội dung câu hỏi, chủ đề, unit và bộ đề mà mình tạo hoặc chỉnh sửa. Đơn vị quản lý nội dung theo quy trình và quyền hạn nội bộ."] },
      { title: "Vận hành và thay đổi dịch vụ", paragraphs: ["OralBank có thể được bảo trì, cập nhật hoặc điều chỉnh để bảo đảm vận hành và đáp ứng nhu cầu của đơn vị. Một số chức năng có thể tạm thời không khả dụng trong thời gian bảo trì hoặc do sự cố của hệ thống/hạ tầng. Quản trị viên đơn vị là đầu mối tiếp nhận thông tin hỗ trợ và thay đổi quyền truy cập."] },
      { title: "Tạm khóa hoặc chấm dứt quyền truy cập", paragraphs: ["Quản trị viên có thể giới hạn hoặc thu hồi quyền truy cập theo yêu cầu của đơn vị, khi tài khoản không còn được phép sử dụng, hoặc khi cần bảo vệ hệ thống và dữ liệu. Việc thu hồi quyền truy cập không tự động xác định cách xử lý dữ liệu liên quan; việc đó tuân theo cấu hình và quy trình quản trị của đơn vị."] },
      { title: "Cập nhật điều khoản", paragraphs: ["Điều khoản có thể được cập nhật khi hệ thống hoặc yêu cầu vận hành thay đổi. Bản hiện hành được đăng tại trang này. Nếu có câu hỏi về điều khoản hoặc quyền truy cập, hãy liên hệ quản trị viên OralBank hoặc quản trị viên đơn vị của bạn."] },
    ]}
  />;
}
