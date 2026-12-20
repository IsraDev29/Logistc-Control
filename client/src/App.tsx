import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import NotFound from "@/pages/NotFound";
import { Route, Switch } from "wouter";
import ErrorBoundary from "./components/ErrorBoundary";
import { ThemeProvider } from "./contexts/ThemeContext";
import Home from "./pages/Home";

function Router() {
  return (
    <Switch>
      <Route path="/" component={Home} />
      <Route path="/asistencia" component={Home} />
      <Route path="/hino-flete" component={Home} />
      <Route path="/efectividad" component={Home} />
      <Route path="/catalogos" component={Home} />
      <Route path="/parametros" component={Home} />
      <Route path="/auditoria" component={Home} />
      <Route path="/reportes" component={Home} />
      <Route path="/planes-reparto" component={Home} />
      <Route path="/mi-plan" component={Home} />
      <Route path="/404" component={NotFound} />
      <Route component={NotFound} />
    </Switch>
  );
}

function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider defaultTheme="light">
        <TooltipProvider>
          <Toaster />
          <Router />
        </TooltipProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}

export default App;
