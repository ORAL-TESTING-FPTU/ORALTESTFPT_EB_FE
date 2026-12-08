import type { Metadata } from "next";
import LegalDocument from "../../components/LegalDocument";

export const metadata: Metadata = {
  title: "Chính sách quyền riêng tư | OralBank",
  description: "Thông tin về dữ liệu OralBank xử lý khi bạn sử dụng hệ thống quản lý bài kiểm tra và kho câu hỏi.",
};

export default function PrivacyPolicyPage() {
  return <LegalDocument
    kind="privacy"
    eyebrow="Minh bạch dữ liệu"
    title="Chính sách quyền riêng tư"
    summary="Chính sách này giải thích dữ liệu OralBank xử lý, mục đích sử dụng và cách bạn có thể trao đổi về dữ liệu của mình."
    updatedAt="08/12/2026"
    sections={[
      { title: "Phạm vi áp dụng", paragraphs: ["OralBank là hệ thống phục vụ quản lý tài khoản, kho câu hỏi, chủ đề, unit và bộ đề thi trong phạm vi đơn vị sử dụng. Chính sách áp dụng khi bạn đăng nhập hoặc sử dụng các chức năng này."] },
      { title: "Dữ liệu được xử lý", paragraphs: ["Tùy chức năng bạn sử dụng, hệ thống có thể xử lý các nhóm dữ liệu sau:"], bullets: ["Thông tin tài khoản như họ tên, email, vai trò và trạng thái tài khoản.", "Nội dung do người dùng có quyền truy cập tạo hoặc quản lý, như câu hỏi, chủ đề, unit và bộ đề.", "Thông tin phiên đăng nhập và nhật ký hoạt động như thời điểm, thao tác, email tài khoản, địa chỉ IP và thông tin trình duyệt/thiết bị gửi kèm yêu cầu."] },
      { title: "Đăng nhập bằng Google", paragraphs: ["Nếu bạn chọn Google Sign-In, OralBank nhận thông tin nhận dạng được Google cung cấp, bao gồm email và thông tin hồ sơ cơ bản cần cho đăng nhập. Hệ thống không yêu cầu quyền truy cập Gmail, Drive hoặc nội dung dịch vụ Google khác. Email phải thuộc miền được cấu hình và tài khoản phải được cấp quyền trong OralBank."] },
      { title: "Mục đích sử dụng", paragraphs: ["Dữ liệu được dùng để xác thực và duy trì phiên, áp dụng quyền truy cập, cung cấp chức năng quản lý học liệu/đề thi, ghi nhận hoạt động phục vụ quản trị và bảo vệ hệ thống, cũng như xử lý yêu cầu hỗ trợ."] },
      { title: "Lưu trữ và bên cung cấp hạ tầng", paragraphs: ["Dữ liệu được lưu trong hạ tầng được cấu hình cho môi trường OralBank đang vận hành. Tùy môi trường triển khai, hạ tầng có thể gồm dịch vụ cơ sở dữ liệu, lưu phiên và nền tảng cloud. Các nhà cung cấp đó có thể xử lý dữ liệu kỹ thuật cần thiết để vận hành dịch vụ theo cấu hình tương ứng.", "Thời gian lưu phiên phụ thuộc cấu hình hệ thống. Nhật ký hoạt động được quản trị viên quản lý theo cấu hình lưu trữ và có thể được xóa bằng chức năng quản trị khi được phép."] },
      { title: "Quyền truy cập và bảo vệ dữ liệu", paragraphs: ["Quyền xem hoặc thay đổi dữ liệu phụ thuộc vai trò và quyền được cấp trong hệ thống. OralBank sử dụng cơ chế xác thực, phân quyền và quản lý phiên để hạn chế truy cập không phù hợp. Người dùng cần bảo vệ thông tin đăng nhập và báo cho quản trị viên khi nghi ngờ tài khoản bị sử dụng trái phép."] },
      { title: "Yêu cầu và cập nhật", paragraphs: ["Để hỏi về dữ liệu, đề nghị sửa thông tin tài khoản hoặc báo cáo vấn đề quyền riêng tư, hãy liên hệ quản trị viên OralBank hoặc quản trị viên đơn vị của bạn. Chính sách có thể được cập nhật khi chức năng hoặc cách triển khai thay đổi; phiên bản hiện hành được đăng tại trang này."] },
    ]}
  />;
}
