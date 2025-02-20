import { Switch, Route, useLocation } from "wouter";
import { Card } from "@/components/ui/card";
import { CardContent } from "@/components/ui/card";

import { Editor } from "@/pages/Editor";
import { QuizList } from "@/pages/QuizList";
import { SharedQuiz } from "@/pages/SharedQuiz";
import { SharedDashboard } from "@/pages/SharedDashboard";
import { useUser } from "./hooks/use-user";
import AuthPage from "./pages/AuthPage";
import { useEffect } from "react";

import { AlertCircle, Loader2 } from "lucide-react";
import { Navigation } from "@/components/Navigation";


function App() {
  const { user, isLoading } = useUser();
  const [location, setLocation] = useLocation();

  // Redirect unauthenticated users trying to access protected routes
  useEffect(() => {
    if (!isLoading) {
      if (!user && location !== '/auth') {
        setLocation('/auth');
      } else if (user && location === '/auth') {
        setLocation('/');
      }
    }
  }, [user, isLoading, location, setLocation]);

  if (isLoading) {
    return (
      <div className="h-screen w-screen flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin" />
      </div>
    );
  }

  // Show auth page if not logged in or explicitly navigating to /auth
  if (!user || location === "/auth") {
    return <AuthPage />;
  }

  return (
    <>
      <Navigation />
      <Switch>
        <Route path="/" component={QuizList} />
        <Route path="/editor" component={Editor} />
        <Route path="/quiz/:id" component={Editor} />
        <Route path="/quiz/:id/share" component={SharedQuiz} />
        <Route path="/shared" component={SharedDashboard} />
        <Route component={NotFound} />
      </Switch>
    </>
  );
}

function NotFound() {
  return (
    <div className="min-h-screen w-full flex items-center justify-center bg-gray-50">
      <Card className="w-full max-w-md mx-4">
        <CardContent className="pt-6">
          <div className="flex mb-4 gap-2">
            <AlertCircle className="h-8 w-8 text-red-500" />
            <h1 className="text-2xl font-bold text-gray-900">404 Page Not Found</h1>
          </div>

          <p className="mt-4 text-sm text-gray-600">
            The page you're looking for doesn't exist.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}

export default App;