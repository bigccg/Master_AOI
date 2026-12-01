import { motion } from 'motion/react';

interface LogoTextProps {
  text: string;
}

const LogoText = ({ text }: LogoTextProps) => {
  return (
    <div className="flex items-center">
      {text.split('').map((char, index) => (
        <motion.span
          key={index}
          initial={{ scale: 1, rotate: 0 }}
          whileHover={{
            y: -3,
            scale: 1.08,
            rotate: [20, 0],
            transition: { type: 'spring', stiffness: 400, damping: 12 },
          }}
          className="tracking-wide text-lg font-bold inline-block cursor-default select-none"
        >
          {char === ' ' ? '\u00A0' : char}
        </motion.span>
      ))}
    </div>
  );
};

export default LogoText;
