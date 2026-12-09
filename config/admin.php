<?php
/**
 * การตั้งค่าสิทธิ์ผู้ดูแลระบบ (Zone & Sheet Topology Manager Configuration)
 * 
 * โฟลเดอร์ config/ มีไฟล์ .htaccess ป้องกันการเข้าถึงจากเว็บภายนอกอยู่แล้ว (Require all denied)
 * ข้อมูลในไฟล์นี้จึงปลอดภัย ไม่สามารถถูกเปิดอ่านผ่าน URL หน้าเว็บได้
 */

declare(strict_types=1);

// Real values (the password) live in config/admin.local.php: untracked (.gitignore), same keys, overrides these.
// Copy config/admin.local.php.example to start. Both empty -> AOI_ADMIN_PASSWORD_HASH is used.
// admin_password may be one string or a list of them (each plain text or a password_hash()); any one signs in.
// Tests point AOI_ADMIN_CONFIG at a temporary file instead of rewriting this one.
$cfg = [
    /*
     |--------------------------------------------------------------------------
     | 1. รหัสผ่านผู้ดูแลระบบ (Admin Password)
     |--------------------------------------------------------------------------
     | สามารถใส่รหัสผ่านที่ต้องการใช้งานได้โดยตรงที่นี่ (เป็นข้อความธรรมดา เช่น 'Admin1234')
     | หรือจะใส่เป็น Password Hash (ขึ้นต้นด้วย $2y$, $argon2id) ก็ได้เช่นกัน
     | 
     | * หากเว้นว่างไว้ ('') ระบบจะสลับไปอ่านจาก Environment Variable AOI_ADMIN_PASSWORD_HASH แทน
     */
    'admin_password' => '', // <--- ใส่รหัสจริงใน config/admin.local.php (ไม่อยู่ใน git) / real password goes in config/admin.local.php (untracked)

    /*
     |--------------------------------------------------------------------------
     | 2. รายการ IP ที่อนุญาต (Allowed IPs / Whitelist)
     |--------------------------------------------------------------------------
     | ระบุ IP เครื่องหรืออุปกรณ์ที่ต้องการอนุญาตให้เข้าถึงระบบจัดการ Zone & Sheet
     | รองรับรูปแบบ:
     |   - IP เดี่ยว: '127.0.0.1', '::1', '192.168.1.50'
     |   - Wildcard: '192.168.1.*'
     |   - Subnet CIDR: '192.168.1.0/24', '10.0.0.0/8'
     | 
     | * หาก IP ตรงกับรายการด้านล่าง ระบบจะล็อกอินให้เป็น Admin อัตโนมัติทันที
     */
    'allowed_ips' => [
        '10.17.86.126',
    ],

    /*
     |--------------------------------------------------------------------------
     | 3. โหมดการตรวจสอบสิทธิ์ (Auth Mode)
     |--------------------------------------------------------------------------
     | เลือกระดับและรูปแบบการตรวจสอบสิทธิ์:
     | 
     |   - 'ip_or_password'  : (ค่าเริ่มต้น - สะดวกและยืดหยุ่น)
     |                         ถ้าเชื่อมต่อจาก IP ใน allowed_ips จะเข้าใช้งานได้ทันทีโดยไม่ต้องใส่รหัสผ่าน
     |                         หากมาจาก IP อื่น ยังสามารถกรอกรหัสผ่านเพื่อเข้าใช้งานได้
     | 
     |   - 'ip_and_password' : (ความปลอดภัยสูงสุด)
     |                         ต้องมาจาก IP ใน allowed_ips เท่านั้น และต้องกรอกรหัสผ่านให้ถูกต้องด้วย
     | 
     |   - 'password_only'   : (ใช้รหัสผ่านอย่างเดียว)
     |                         ตรวจสอบเฉพาะรหัสผ่าน ไม่สนใจว่ามาจาก IP ใด
     */
    'mode' => 'ip_or_password',
];

$local = __DIR__ . '/admin.local.php';
if (is_file($local)) {
    $override = require $local;
    if (is_array($override)) {
        $cfg = array_replace($cfg, $override);
    }
}

return $cfg;
