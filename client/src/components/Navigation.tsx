import { useUser } from "@/hooks/use-user";
import { useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { Home, LogOut, LogIn, List } from "lucide-react";

export function Navigation() {
  const { user, logout } = useUser();
  const [location, setLocation] = useLocation();

  const handleLogout = async () => {
    await logout();
    setLocation('/auth');
  };

  return (
    <nav className="border-b bg-background p-4">
      <div className="container mx-auto flex justify-between items-center">
        <div className="flex items-center gap-2">
          <Button 
            variant="ghost" 
            onClick={() => setLocation('/')}
            className="flex items-center gap-2"
          >
            <Home className="w-4 h-4" />
            Home
          </Button>
          {user && (
            <Button 
              variant="ghost" 
              onClick={() => setLocation('/my-quizzes')}
              className="flex items-center gap-2"
            >
              <List className="w-4 h-4" />
              My Quizzes
            </Button>
          )}
        </div>
        {user ? (
          <Button 
            variant="ghost" 
            onClick={handleLogout}
            className="flex items-center gap-2"
          >
            <LogOut className="w-4 h-4" />
            Logout
          </Button>
        ) : (
          <Button 
            variant="ghost" 
            onClick={() => setLocation('/auth')}
            className="flex items-center gap-2"
          >
            <LogIn className="w-4 h-4" />
            Login
          </Button>
        )}
      </div>
    </nav>
  );
}