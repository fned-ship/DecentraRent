import { Link } from 'react-router'
import Container from '../components/ui/Container.jsx'
import EmptyState from '../components/ui/EmptyState.jsx'
import Button from '../components/ui/Button.jsx'

export default function NotFound() {
  return (
    <Container>
      <EmptyState title="Page not found" description="The page you are looking for does not exist.">
        <Link to="/">
          <Button>Back to home</Button>
        </Link>
      </EmptyState>
    </Container>
  )
}