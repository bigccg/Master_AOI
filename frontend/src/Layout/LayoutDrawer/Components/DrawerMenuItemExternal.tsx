import { FADE_CLASS, fadeStyle } from "./drawerMotion";

interface DrawerMenuItemExternalProps {
  icon: string; // icon เป็น path รูปภาพ
  label: string; // ชื่อเมนู
  href: string; // ลิงก์ไปหน้าใหม่ (external หรือ reload)
  isOpen: boolean; // ใช้ควบคุม mini drawer
  newTab?: boolean; // เปิดในแท็บใหม่?
}

const DrawerMenuItemExternal = ({
  icon,
  label,
  href,
  isOpen,
  newTab = false,
}: DrawerMenuItemExternalProps) => {
  return (
    <a
      href={href}
      target={newTab ? "_blank" : "_self"}
      rel={newTab ? "noopener noreferrer" : undefined}
      title={isOpen ? undefined : label}
      className="flex items-center gap-3 py-2 pl-5 pr-2 rounded-lg cursor-pointer transition-colors duration-200 motion-reduce:transition-none hover:bg-base-300"
    >
      <img
        src={icon}
        alt="menu icon"
        width={24}
        height={24}
        className="size-6 shrink-0 object-contain"
      />
      <span style={fadeStyle(isOpen)} className={`font-bold text-sm ${FADE_CLASS}`}>
        {label}
      </span>
    </a>
  );
};

export default DrawerMenuItemExternal;

//   {/* ไปหน้าใหม่ในแท็บเดียวกัน */}
//       <DrawerMenuItemExternal
//         icon={production_app}
//         label="Go to External"
//         href="https://www.google.com"
//         isOpen={isOpen}
//       />

//       {/* ไปหน้าใหม่ในแท็บใหม่ */}
//       <DrawerMenuItemExternal
//         icon={production_app}
//         label="Open Docs"
//         href="https://mui.com/"
//         isOpen={isOpen}
//         newTab
//       />
