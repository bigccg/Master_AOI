import DrawerHeader from './Drawer.Config/DrawerHeader';
import DrawerMenu from './Drawer.Config/DrawerMenu';
import DrawerFooter from './Drawer.Config/DrawerFooter';

interface DrawerProps {
  isOpen: boolean;
  toggleDrawer: () => void;
}

const Drawer = ({ isOpen, toggleDrawer }: DrawerProps) => {
  return (
    <div data-tour="sidebar" className="dw-slot no-print print:hidden">
      <aside className="dw-aside bg-base-200" aria-label="Main menu">
        <DrawerHeader isOpen={isOpen} toggleDrawer={toggleDrawer} />
        <DrawerMenu isOpen={isOpen} toggleDrawer={toggleDrawer} />
        <DrawerFooter isOpen={isOpen} />
      </aside>
      <div className="dw-edge" aria-hidden="true" />
    </div>
  );
};

export default Drawer;
