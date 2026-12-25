package ma.anis.gymsupply;

import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.ResponseStatus;

@ResponseStatus(HttpStatus.BAD_REQUEST)
class RegleException extends RuntimeException {
    RegleException(String message) { super(message); }
}
